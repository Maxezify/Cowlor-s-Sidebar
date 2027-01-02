
/*! esm-env 1.2.2 — Licence
Copyright 2022 Benjamin McCann

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the “Software”), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED “AS IS”, WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
*/
/*! idb 8.0.4 — Licence
ISC License (ISC)
Copyright (c) 2016, Jake Archibald <jaffathecake@gmail.com>

Permission to use, copy, modify, and/or distribute this software for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.

THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT, INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF THIS SOFTWARE.
*/
/*! svelte 5.63.0 — Licence
Copyright (c) 2016-2026 [Svelte Contributors](https://github.com/sveltejs/svelte/graphs/contributors)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
*/
(function() {

	var HYDRATION_ERROR = {};
	var UNINITIALIZED = Symbol("uninitialized");
	var FILENAME = Symbol("filename");
	var NAMESPACE_SVG = "http://www.w3.org/2000/svg";
	var NAMESPACE_MATHML = "http://www.w3.org/1998/Math/MathML";
	var dev_fallback_default = !"production".toLowerCase().startsWith("prod");

	var is_array = Array.isArray;
	var index_of = Array.prototype.indexOf;
	var includes = Array.prototype.includes;
	var array_from = Array.from;
	var define_property = Object.defineProperty;
	var get_descriptor = Object.getOwnPropertyDescriptor;
	var get_descriptors = Object.getOwnPropertyDescriptors;
	var object_prototype = Object.prototype;
	var array_prototype = Array.prototype;
	var get_prototype_of = Object.getPrototypeOf;
	var is_extensible = Object.isExtensible;
	var has_own_property = Object.prototype.hasOwnProperty;
	var noop = () => {};

	function run_all(arr) {
		for (var i = 0; i < arr.length; i++) arr[i]();
	}

	function deferred() {

		var resolve;

		var reject;
		return {
			promise: new Promise((res, rej) => {
				resolve = res;
				reject = rej;
			}),
			resolve,
			reject
		};
	}

	var MANAGED_EFFECT = 1 << 24;
	var DIRTY = 2048;
	var MAYBE_DIRTY = 4096;

	var INERT = 8192;
	var DESTROYED = 16384;

	var REACTION_RAN = 32768;

	var DESTROYING = 1 << 25;

	var EFFECT_TRANSPARENT = 65536;
	var EAGER_EFFECT = 1 << 17;
	var EFFECT_PRESERVED = 1 << 19;

	var EFFECT_OFFSCREEN = 1 << 28;
	var REACTION_IS_UPDATING = 1 << 21;
	var ASYNC = 1 << 22;
	var ERROR_VALUE = 1 << 23;

	var HAS_ABORT_CONTROLLER = 1 << 27;

	var ASSIGNED = 1 << 26;
	var STATE_SYMBOL = Symbol("$state");

	var COMPONENT_SYMBOL = Symbol("component");
	var LEGACY_PROPS = Symbol("legacy props");
	var PROXY_PATH_SYMBOL = Symbol("proxy path");
	var ATTRIBUTES_CACHE = Symbol("attributes");
	var CLASS_CACHE = Symbol("class");
	var STYLE_CACHE = Symbol("style");
	var TEXT_CACHE = Symbol("text");
	var FORM_RESET_HANDLER = Symbol("form reset");

	var HMR_ANCHOR = Symbol("hmr anchor");

	var STALE_REACTION = new class StaleReactionError extends Error {
		name = "StaleReactionError";
		message = "The reaction that called `getAbortSignal()` was re-run or destroyed";
	}();
	var IS_XHTML = !!globalThis.document?.contentType &&   globalThis.document.contentType.includes("xml");
	var CUSTOM_RENDERER_NODE_TYPE_MAP =   ({
		fragment: 11,
		element: 1,
		text: 3,
		comment: 8
	});

	var bold = "font-weight: bold";
	var normal = "font-weight: normal";

	function await_reactivity_loss(values) {
		if (dev_fallback_default) console.warn(`%c[svelte] await_reactivity_loss\n%c${`Detected reactivity loss when reading \`${values.name}\`. This happens when state is read in an async function after an earlier \`await\``}\nhttps://svelte.dev/e/await_reactivity_loss`, bold, normal);
		else console.warn(`https://svelte.dev/e/await_reactivity_loss`);
	}

	function derived_inert(values) {
		if (dev_fallback_default) console.warn(`%c[svelte] derived_inert\n%cReading a derived belonging to a now-destroyed effect may result in stale values\nhttps://svelte.dev/e/derived_inert`, bold, normal);
		else console.warn(`https://svelte.dev/e/derived_inert`);
	}

	function flush_sync_ignored(values) {
		if (dev_fallback_default) console.warn(`%c[svelte] flush_sync_ignored\n%cIn Svelte 6, \`flushSync\` will be a no-op while updates are being processed. Its callback will still run, but pending updates will not be flushed by this call. Using the \`experimental.async\` flag opts into this behaviour today\nhttps://svelte.dev/e/flush_sync_ignored`, bold, normal);
		else console.warn(`https://svelte.dev/e/flush_sync_ignored`);
	}

	function hydration_attribute_changed(values) {
		if (dev_fallback_default) console.warn(`%c[svelte] hydration_attribute_changed\n%c${`The \`${values.attribute}\` attribute on \`${values.html}\` changed its value between server and client renders. The client value, \`${values.value}\`, will be ignored in favour of the server value`}\nhttps://svelte.dev/e/hydration_attribute_changed`, bold, normal);
		else console.warn(`https://svelte.dev/e/hydration_attribute_changed`);
	}

	function hydration_mismatch(values) {
		if (dev_fallback_default) console.warn(`%c[svelte] hydration_mismatch\n%c${values?.location !== void 0 ? `Hydration failed because the initial UI does not match what was rendered on the server. The error occurred near ${values.location}` : `Hydration failed because the initial UI does not match what was rendered on the server`}\nhttps://svelte.dev/e/hydration_mismatch`, bold, normal);
		else console.warn(`https://svelte.dev/e/hydration_mismatch`);
	}

	function select_multiple_invalid_value(values) {
		if (dev_fallback_default) console.warn(`%c[svelte] select_multiple_invalid_value\n%cThe \`value\` property of a \`<select multiple>\` element should be an array, but it received a non-array value. The selection will be kept as is.\nhttps://svelte.dev/e/select_multiple_invalid_value`, bold, normal);
		else console.warn(`https://svelte.dev/e/select_multiple_invalid_value`);
	}

	function state_proxy_equality_mismatch(values) {
		if (dev_fallback_default) console.warn(`%c[svelte] state_proxy_equality_mismatch\n%c${`Reactive \`$state(...)\` proxies and the values they proxy have different identities. Because of this, comparisons with \`${values.operator}\` will produce unexpected results`}\nhttps://svelte.dev/e/state_proxy_equality_mismatch`, bold, normal);
		else console.warn(`https://svelte.dev/e/state_proxy_equality_mismatch`);
	}

	function svelte_boundary_reset_noop(values) {
		if (dev_fallback_default) console.warn(`%c[svelte] svelte_boundary_reset_noop\n%cA \`<svelte:boundary>\` \`reset\` function only resets the boundary the first time it is called\nhttps://svelte.dev/e/svelte_boundary_reset_noop`, bold, normal);
		else console.warn(`https://svelte.dev/e/svelte_boundary_reset_noop`);
	}

	var hydrating = false;

	function set_hydrating(value) {
		hydrating = value;
	}
	var hydrating_data = false;

	function set_hydrating_data(value) {
		hydrating_data = value;
	}

	var hydrate_node;

	function set_hydrate_node(node) {
		if (node === null) {
			hydration_mismatch();
			throw HYDRATION_ERROR;
		}
		return hydrate_node = node;
	}
	function hydrate_next() {
		return set_hydrate_node(  get_next_sibling(hydrate_node));
	}

	function reset(node) {
		if (!hydrating) return;
		if (  get_next_sibling(hydrate_node) !== null) {
			hydration_mismatch();
			throw HYDRATION_ERROR;
		}
		hydrate_node = node;
	}
	function next$12(count = 1) {
		if (hydrating) {
			var i = count;
			var node = hydrate_node;
			while (i--) node =   (  get_next_sibling(node));
			hydrate_node = node;
		}
	}

	function skip_nodes(remove = true) {
		var depth = 0;
		var node = hydrate_node;
		while (true) {
			if (node_type(node) === 8) {
				var data = get_node_value(node) ?? "";
				if (data === "]") {
					if (depth === 0) return node;
					depth -= 1;
				} else if (data === "[" || data === "[!" || data.startsWith("[?") || data[0] === "[" && !isNaN(Number(data.slice(1)))) depth += 1;
			}
			var next =   (  get_next_sibling(node));
			if (remove) remove_node(node);
			node = next;
		}
	}

	function read_hydration_instruction(node) {
		if (!node || node_type(node) !== 8) {
			hydration_mismatch();
			throw HYDRATION_ERROR;
		}
		return get_node_value(node) ?? "";
	}

	function equals(value) {
		return value === this.v;
	}

	function safe_not_equal(a, b) {
		return a != a ? b == b : a !== b || a !== null && typeof a === "object" || typeof a === "function";
	}

	function safe_equals(value) {
		return !safe_not_equal(value, this.v);
	}

	function invalid_snippet(values) {
		if (dev_fallback_default) {
			const error =   new Error(`invalid_snippet\nCould not \`{@render}\` a non-snippet value\nhttps://svelte.dev/e/invalid_snippet`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/invalid_snippet`);
	}

	function invalid_snippet_nullish(values) {
		if (dev_fallback_default) {
			const error =   new Error(`invalid_snippet_nullish\nCould not \`{@render}\` snippet due to the expression being \`null\` or \`undefined\`. Consider using optional chaining \`{@render snippet?.()}\`\nhttps://svelte.dev/e/invalid_snippet_nullish`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/invalid_snippet_nullish`);
	}

	function invariant_violation(values) {
		if (dev_fallback_default) {
			const error =   new Error(`invariant_violation\n${`An invariant violation occurred, meaning Svelte's internal assumptions were flawed. This is a bug in Svelte, not your app — please open an issue at https://github.com/sveltejs/svelte, citing the following message: "${values.message}"`}\nhttps://svelte.dev/e/invariant_violation`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/invariant_violation`);
	}

	function bind_invalid_checkbox_value(values) {
		if (dev_fallback_default) {
			const error =   new Error(`bind_invalid_checkbox_value\nUsing \`bind:value\` together with a checkbox input is not allowed. Use \`bind:checked\` instead\nhttps://svelte.dev/e/bind_invalid_checkbox_value`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/bind_invalid_checkbox_value`);
	}

	function custom_renderer_unsupported_operation(values) {
		if (dev_fallback_default) {
			const error =   new Error(`custom_renderer_unsupported_operation\n${`\`${values.operation}\` is not supported when rendering with a custom renderer`}\nhttps://svelte.dev/e/custom_renderer_unsupported_operation`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/custom_renderer_unsupported_operation`);
	}

	function derived_references_self(values) {
		if (dev_fallback_default) {
			const error =   new Error(`derived_references_self\nA derived value cannot reference itself recursively\nhttps://svelte.dev/e/derived_references_self`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/derived_references_self`);
	}

	function each_key_duplicate(values) {
		if (dev_fallback_default) {
			const error =   new Error(`each_key_duplicate\n${values?.value !== void 0 ? `Keyed each block has duplicate key \`${values.value}\` at indexes ${values.a} and ${values.b}` : `Keyed each block has duplicate key at indexes ${values.a} and ${values.b}`}\nhttps://svelte.dev/e/each_key_duplicate`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/each_key_duplicate`);
	}

	function each_key_volatile(values) {
		if (dev_fallback_default) {
			const error =   new Error(`each_key_volatile\n${`Keyed each block has key that is not idempotent — the key for item at index ${values.index} was \`${values.a}\` but is now \`${values.b}\`. Keys must be the same each time for a given item`}\nhttps://svelte.dev/e/each_key_volatile`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/each_key_volatile`);
	}

	function effect_in_teardown(values) {
		if (dev_fallback_default) {
			const error =   new Error(`effect_in_teardown\n${`\`${values.rune}\` cannot be used inside an effect cleanup function`}\nhttps://svelte.dev/e/effect_in_teardown`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/effect_in_teardown`);
	}

	function effect_in_unowned_derived(values) {
		if (dev_fallback_default) {
			const error =   new Error(`effect_in_unowned_derived\nEffect cannot be created inside a \`$derived\` value that was not itself created inside an effect\nhttps://svelte.dev/e/effect_in_unowned_derived`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/effect_in_unowned_derived`);
	}

	function effect_orphan(values) {
		if (dev_fallback_default) {
			const error =   new Error(`effect_orphan\n${`\`${values.rune}\` can only be used inside an effect (e.g. during component initialisation)`}\nhttps://svelte.dev/e/effect_orphan`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/effect_orphan`);
	}

	function effect_update_depth_exceeded(values) {
		if (dev_fallback_default) {
			const error =   new Error(`effect_update_depth_exceeded\nMaximum update depth exceeded. This typically indicates that an effect reads and writes the same piece of state\nhttps://svelte.dev/e/effect_update_depth_exceeded`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/effect_update_depth_exceeded`);
	}

	function invalid_bundler_config(values) {
		if (dev_fallback_default) {
			const error =   new Error(`invalid_bundler_config\nSvelte's DOM operations have not been initialized. This can happen if a bundler incorrectly removes side-effect-only imports. Check the \`sideEffects\` setting in your package.json\nhttps://svelte.dev/e/invalid_bundler_config`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/invalid_bundler_config`);
	}

	function props_invalid_value(values) {
		if (dev_fallback_default) {
			const error =   new Error(`props_invalid_value\n${`Cannot do \`bind:${values.key}={undefined}\` when \`${values.key}\` has a fallback value`}\nhttps://svelte.dev/e/props_invalid_value`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/props_invalid_value`);
	}

	function rune_outside_svelte(values) {
		if (dev_fallback_default) {
			const error =   new Error(`rune_outside_svelte\n${`The \`${values.rune}\` rune is only available inside \`.svelte\` and \`.svelte.js/ts\` files`}\nhttps://svelte.dev/e/rune_outside_svelte`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/rune_outside_svelte`);
	}

	function state_descriptors_fixed(values) {
		if (dev_fallback_default) {
			const error =   new Error(`state_descriptors_fixed\nProperty descriptors defined on \`$state\` objects must contain \`value\` and always be \`enumerable\`, \`configurable\` and \`writable\`.\nhttps://svelte.dev/e/state_descriptors_fixed`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/state_descriptors_fixed`);
	}

	function state_prototype_fixed(values) {
		if (dev_fallback_default) {
			const error =   new Error(`state_prototype_fixed\nCannot set prototype of \`$state\` object\nhttps://svelte.dev/e/state_prototype_fixed`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/state_prototype_fixed`);
	}

	function state_unsafe_mutation(values) {
		if (dev_fallback_default) {
			const error =   new Error(`state_unsafe_mutation\nUpdating state inside \`$derived(...)\`, \`$inspect(...)\` or a template expression is forbidden. If the value should not be reactive, declare it without \`$state\`\nhttps://svelte.dev/e/state_unsafe_mutation`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/state_unsafe_mutation`);
	}

	function svelte_boundary_reset_onerror(values) {
		if (dev_fallback_default) {
			const error =   new Error(`svelte_boundary_reset_onerror\nA \`<svelte:boundary>\` \`reset\` function cannot be called while an error is still being handled\nhttps://svelte.dev/e/svelte_boundary_reset_onerror`);
			error.name = "Svelte error";
			throw error;
		} else throw new Error(`https://svelte.dev/e/svelte_boundary_reset_onerror`);
	}

	var micro_tasks = [];
	function run_micro_tasks() {
		var tasks = micro_tasks;
		micro_tasks = [];
		run_all(tasks);
	}

	function queue_micro_task(fn) {
		if (micro_tasks.length === 0 && !is_flushing_sync) {
			var tasks = micro_tasks;
			queueMicrotask(() => {
				if (tasks === micro_tasks) run_micro_tasks();
			});
		}
		micro_tasks.push(fn);
	}

	function flush_tasks() {
		while (micro_tasks.length > 0) run_micro_tasks();
	}

	var STATUS_MASK = ~(DIRTY | MAYBE_DIRTY);

	function set_signal_status(signal, status) {
		signal.f = signal.f & STATUS_MASK | status;
	}

	function update_derived_status(derived) {
		if ((derived.f & 512) !== 0 || derived.edges === null) set_signal_status(derived, 0);
		else set_signal_status(derived, MAYBE_DIRTY);
	}

	function get_error(label) {
		const error =   new Error();
		const stack = get_stack();
		if (stack.length === 0) return null;
		stack.unshift("\n");
		define_property(error, "stack", { value: stack.join("\n") });
		define_property(error, "name", { value: label });
		return error  ;
	}

	function get_stack() {
		const limit = Error.stackTraceLimit;
		Error.stackTraceLimit = 1e400;
		const stack = (  new Error()).stack;
		Error.stackTraceLimit = limit;
		if (!stack) return [];
		const lines = stack.split("\n");
		const new_lines = [];
		for (let i = 0; i < lines.length; i++) {
			const line = lines[i];
			const posixified = line.replaceAll("\\", "/");
			if (line.trim() === "Error") continue;
			if (line.includes("validate_each_keys")) return [];
			if (posixified.includes("svelte/src/internal") || posixified.includes("node_modules/.vite")) continue;
			new_lines.push(line);
		}
		return new_lines;
	}

	function invariant(condition, message) {
		if (!dev_fallback_default) throw new Error("invariant(...) was not guarded by if (DEV)");
		if (!condition) invariant_violation({ message });
	}

	var component_context = null;

	function set_component_context(context) {
		component_context = context;
	}

	var dev_stack = null;

	function set_dev_stack(stack) {
		dev_stack = stack;
	}

	var dev_current_component_function = null;

	function set_dev_current_component_function(fn) {
		dev_current_component_function = fn;
	}

	function push(props, runes = false, fn) {
		component_context = {
			p: component_context,
			i: false,
			c: null,
			e: null,
			s: props,
			x: null,
			r  : active_effect,
			l: null
		};
		if (dev_fallback_default) {
			component_context.function = fn;
			dev_current_component_function = fn;
		}
	}

	function pop(component) {
		var context =   (component_context);
		var effects = context.e;
		if (effects !== null) {
			context.e = null;
			for (var fn of effects) create_user_effect(fn);
		}
		if (component !== void 0) context.x = component;
		context.i = true;
		component_context = context.p;
		if (dev_fallback_default) dev_current_component_function = component_context?.function ?? null;
		return mark_as_component(component);
	}

	function mark_as_component(component = {}) {
		define_property(component, COMPONENT_SYMBOL, { value: true });
		return component;
	}

	function is_runes() {
		return true;
	}

	var current_renderer = null;

	function flatten(blockers, sync, async, fn) {
		var deriveds = sync.map(is_runes() ? derived : derived_safe_equal);
		if (dev_fallback_default) deriveds.forEach((d, i) => {
			d.label = sync[i].toString().replace("() => ", "").replaceAll("$.eager(() => ", "$state.eager(").replace(/\$\.get\((.+?)\)/g, (_, id) => id);
		});
		fn(deriveds);
	}

	var current_runner = null;

	function merge_target(batch) {
		while (batch.merged !== null) batch = batch.merged;
		return batch;
	}

	var reactivity_loss_tracker = null;
	var recent_async_deriveds =   new Set();

	function derived(fn) {
		var flags = 2 | DIRTY;
		if (active_effect !== null) active_effect.f |= EFFECT_PRESERVED;
		return {
			ctx: component_context,
			deps: null,
			dv: null,
			edges: null,
			effects: null,
			equals,
			f: flags,
			fn,
			reactions: null,
			mv: 0,
			rv: 0,
			v  : UNINITIALIZED,
			wv: 0,
			parent: active_effect,
			ac: null
		};
	}

	function user_derived(fn) {
		const d =   derived(fn);
		push_reaction_value(d);
		return d;
	}

	function derived_safe_equal(fn) {
		const signal =   derived(fn);
		signal.equals = safe_equals;
		return signal;
	}

	function destroy_derived_effects(derived) {
		var effects = derived.effects;
		if (effects !== null) {
			derived.effects = null;
			for (var i = 0; i < effects.length; i += 1) destroy_effect(
				effects[i]

			);
		}
	}

	var stack = [];

	function execute_derived(derived) {
		var prev_active_effect = active_effect;
		var parent = derived.parent;
		if (!is_destroying_effect && parent !== null && derived.v !== UNINITIALIZED && (parent.f & 24576) !== 0) {
			derived_inert();
			update_derived_status(derived);
			return derived.v;
		}
		if (dev_fallback_default && includes.call(stack, derived)) derived_references_self();
		set_active_effect(parent);
		var prev_eager_effects = eager_effects;
		if (dev_fallback_default) {
			set_eager_effects(  new Set());
			stack.push(derived);
		}
		try {
			destroy_derived_effects(derived);
			return update_reaction(derived);
		} finally {
			set_active_effect(prev_active_effect);
			if (dev_fallback_default) {
				set_eager_effects(prev_eager_effects);
				stack.pop();
			}
		}
	}

	function update_derived(signal) {
		var derived =   (signal);
		if (!is_dirty(derived)) return;
		var records = view_batch?.records;
		var record = records?.get(derived);
		var owner = record === void 0 ? null : get_live_effect(derived);
		if (record !== void 0 && is_current(record.deps, record.dv, owner)) {
			if (is_destroyed(owner)) return;
			  records.delete(derived);
			promote_record(derived, record);
		} else execute_derived(derived);
	}

	function get_view(derived) {
		return derived;
	}

	function freeze_derived_effects(derived) {
		if (derived.effects === null) return;
		for (const e of derived.effects) if (e.teardown || (e.f & 0x8000000) !== 0) {
			e.teardown?.();
			abort_all(e);
			if (e.fn !== null) e.teardown = noop;
			remove_reactions(e);
			destroy_effect_children(e);
		}
	}

	function unfreeze_derived_effects(derived) {
		if (derived.effects === null) return;
		for (const e of derived.effects) if (e.teardown && e.fn !== null) update_effect(e);
	}

	var first_batch = null;

	var last_batch = null;

	var current_batch = null;

	var processing_batch = null;

	var teardown_context = null;

	function set_teardown_context(context) {
		teardown_context = context;
	}

	function push_teardown_context(values) {
		var context = teardown_context = {
			reverted_values: new Map(teardown_context?.reverted_values),
			derived_cache: null,
			parent: teardown_context
		};
		for (const [source, value] of values ?? []) context.reverted_values.set(source, value);
		return context;
	}

	function teardown_write(source, invalidate) {
		for (var context = teardown_context; context !== null; context = context.parent) {
			var values = context.reverted_values;
			if (invalidate !== void 0) {
				var previous = values.get(source);
				if (previous === void 0 || previous.v === batch_value(source)) continue;
				values.set(invalidate, {
					v: invalidate.v,
					wv: increment_write_version(),
					e: false,
					assigned: false
				});
			}
			values.delete(source);
			context.derived_cache?.clear();
		}
	}

	var batch_values = null;

	function batch_value(source) {
		return (batch_values?.get(source) ?? source).v;
	}

	var view_cache = null;

	var view_batch = null;

	var last_scheduled_effect = null;
	var is_flushing_sync = false;

	var collected_effects = null;

	var legacy_updates = null;
	var flush_count = 0;

	var source_stacks =   new Set();
	var mark_version = 0;

	function next_mark_version() {
		return ++mark_version;
	}
	var uid = 1;

	var last_processed = null;

	var traversal_version = 0;

	var active_roots_stack = [];

	var active_version_stack = [];

	function enqueue_detached_root(effect) {
		for (let i = active_version_stack.length - 1; i >= 0; i--) if (effect.wv >= active_version_stack[i]) active_roots_stack[i].push(effect);
	}
	var Batch = class Batch {
		id = uid++;

		started = false;
		linked = true;

		prev = null;

		next = null;

		async_deriveds = null;

		current =   new Map();

		previous =   new Map();

		records = null;

		folded = [];

		#commit_callbacks = null;

		#discard_callbacks = null;

		#pending = null;

		#decremented = [];

		#deferred = null;

		#unprocessed = null;

		#scheduled = [];

		#skipped_branches = null;

		#unskipped_branches = null;
		is_fork = false;

		merged = null;

		merge_requests = null;
		#committed = false;
		#decrement_queued = false;
		constructor() {
			if (last_batch === null) first_batch = last_batch = this;
			else {
				last_batch.next = this;
				this.prev = last_batch;
			}
			last_batch = this;
		}
		#is_deferred() {
			return false;
		}

		#skips(effect) {
			if (this.#skipped_branches?.has(effect)) return true;
			if (this.#unskipped_branches?.has(effect)) return false;
			if ((effect.f & 268435456) !== 0) return true;
			for (var i = this.folded.length - 1; i >= 0; i--) {
				var batch = this.folded[i];
				if (batch.#skipped_branches?.has(effect)) return true;
				if (batch.#unskipped_branches?.has(effect)) return false;
			}
			return false;
		}

		is_skipped(effect) {
			for (var e =   (effect); e !== null; e = e.parent) if (this.#skips(e)) return true;
			return false;
		}

		is_blocked_by(effect, root = null) {
			return false;
		}

		is_boundary_ready(root) {
			return true;
		}

		skip_effect(effect) {
			(this.#skipped_branches ??=   new Set()).add(effect);
			this.#unskipped_branches?.delete(effect);
		}

		unskip_effect(effect) {
			if (this.#skipped_branches?.delete(effect) || !this.#unskipped_branches?.has(effect) && (effect.f & 268435456) !== 0) this.revalidate_branch(effect);
			(this.#unskipped_branches ??=   new Set()).add(effect);
		}

		get has_skipped_branches() {
			return this.#skipped_branches !== null && this.#skipped_branches.size > 0;
		}

		unskip_new_effect(effect) {
			(this.#unskipped_branches ??=   new Set()).add(effect);
		}

		revalidate_branch(effect) {
			for (var e = effect.first; e !== null; e = e.next) {
				var flags = e.f;
				if ((flags & 24576) === 0 && !this.#skips(e)) {
					if ((flags & 131168) === 0 && e.fn !== null) this.schedule(e, MAYBE_DIRTY);
					this.revalidate_branch(e);
				}
			}
		}

		#resolve(version) {

			var roots = [];
			for (const effect of this.#scheduled) {
				if ((effect.f & 24576) !== 0 || (effect.f & 6144) === 0) continue;
				var e = effect;
				var covered = false;
				while (e.parent !== null) {
					e = e.parent;
					if ((e.f & 96) !== 0) {
						if (e.wv === version) {
							covered = true;
							break;
						}
						e.wv = version;
					}
				}
				if (!covered) roots.push(e);
			}
			this.#scheduled = [];
			return roots;
		}
		#process() {

			var batch = this;
			while (batch !== null) batch = batch.#process_step();
		}

		#process_step() {
			current_batch = processing_batch = this;
			if (this.#pending !== null && this.#decremented.length > 0) {
				for (const effect of this.#decremented) {
					var count = this.#pending.get(effect) ?? 0;
					if (count <= 1) this.#pending.delete(effect);
					else this.#pending.set(effect, count - 1);
				}
				this.#decremented.length = 0;
			}
			teardown_context?.derived_cache?.clear();
			this.started = true;
			last_processed = this.id;
			if (this.#unprocessed !== null) {
				for (const [e, status] of this.#unprocessed) this.#add(e, status);
				this.#unprocessed.clear();
			}
			if (dev_fallback_default) for (const value of this.current.keys()) source_stacks.add(value);
			this.activate();

			var effects = collected_effects = [];

			var render_effects = [];

			var updates = legacy_updates = [];
			traversal_version + 1;
			while (this.#scheduled.length > 0) {
				if (flush_count++ > 1e3) {
					this.#unlink();
					infinite_loop_guard();
				}
				var version = ++traversal_version;
				var roots = this.#resolve(version);
				active_roots_stack.push(roots);
				active_version_stack.push(version);
				try {
					for (let i = 0; i < roots.length; i++) {
						var root = roots[i];
						if ((root.f & 16384) !== 0) continue;
						this.#traverse(root, effects, render_effects, version);
					}
				} catch (e) {
					const is_deferred = this.#is_deferred();
					if (is_deferred) {
						this.#defer_effects(render_effects);
						this.#defer_effects(effects);
						this.#defer_effects(this.#scheduled);
						this.#defer_effects(updates);
					} else {
						for (const effect of this.#scheduled) set_signal_status(effect, 0);
						for (const effect of updates) set_signal_status(effect, 0);
					}
					this.#scheduled = [];
					for (const root of roots) reset_branch(root, 0);
					if (!is_deferred) this.discard();
					throw e;
				} finally {
					active_roots_stack.pop();
					active_version_stack.pop();
				}
				if (this.#scheduled.length > 0) {
					for (const effect of render_effects) this.#scheduled.push(effect);
					for (const effect of effects) this.#scheduled.push(effect);
					render_effects.length = 0;
					effects.length = 0;
				}
			}
			current_batch = null;
			if (updates.length > 0) {
				var batch = Batch.ensure();
				for (const e of updates) if ((e.f & 6144) !== 0) batch.schedule(e, MAYBE_DIRTY);
			}
			collected_effects = null;
			legacy_updates = null;
			if (this.merge_requests !== null && this.merge_requests.size > 0) {
				const sorted = Array.from(this.merge_requests, merge_target).filter((batch) => batch !== this && batch.linked && !batch.is_fork).sort((a, b) => a.id - b.id);
				this.merge_requests.clear();
				if (sorted.length > 0) {
					this.#defer_effects(render_effects);
					this.#defer_effects(effects);

					var target = this;
					var i = sorted.length;
					while (i--) {
						var earlier = sorted[i];
						if (earlier === target) continue;
						earlier.#merge(target);
						target = earlier;
					}
					return target;
				}
			}
			const earlier_batch = this.#find_earlier_batch();
			if (earlier_batch) {
				this.#defer_effects(render_effects);
				this.#defer_effects(effects);
				earlier_batch.#merge(this);
				return earlier_batch;
			}
			this.#release_records(true);
			this.#run_callbacks(this.#commit_callbacks);
			var was_flushing_effects = is_flushing_effects;
			var previous_captured_writes = captured_writes;
			try {
				is_flushing_effects = true;
				flush_queued_effects(effects, flush_queued_effects(render_effects));
			} finally {
				is_flushing_effects = was_flushing_effects;
				captured_writes = previous_captured_writes;
			}
			this.#deferred?.resolve();
			var next_batch =     (current_batch);
			if (!this.#pending?.size && (this.#scheduled.length === 0 || next_batch !== null)) this.#unlink();
			if (next_batch !== null) {
				if (teardown_context !== null) {
					for (const [source, snapshot] of teardown_context.reverted_values) if (next_batch.previous.get(source)?.wv !== snapshot.wv) teardown_context.reverted_values.delete(source);
				}
			}
			return next_batch;
		}

		#revalidate(sources) {}

		#traverse(root, effects, render_effects, version) {
			root.wv = version - 1;
			var effect = root.first;
			while (effect !== null) {
				var flags = effect.f;
				var is_branch = (flags & 96) !== 0;
				if (!(is_branch && effect.wv < version || (flags & 139264) !== 0 || this.#skips(effect)) && effect.fn !== null) {
					if (is_branch) {
						if ((flags & 64) !== 0) effect.wv = version - 1;
					} else if ((flags & 4) !== 0) effects.push(effect);
					else if ((flags & 1048576) !== 0) render_effects.push(effect);
					else if (is_dirty(effect)) update_effect(effect);
					var child = effect.first;
					if (child !== null) {
						effect = child;
						continue;
					}
				}
				while (effect !== null) {
					var next = effect.next;
					if (next !== null) {
						effect = next;
						break;
					}
					effect = effect.parent;
				}
			}
		}
		#find_earlier_batch() {
			for (var batch = this.prev; batch !== null; batch = batch.prev) if (!batch.is_fork && this.#intersects(batch)) return batch;
			return null;
		}

		#intersects(batch) {
			for (const source of this.current.keys()) if (batch.current.has(source)) return true;
			return false;
		}

		#merge(batch) {
			if (dev_fallback_default) invariant(batch.#scheduled.length === 0, "Batch has scheduled effects");
			if (batch.merge_requests !== null) {
				for (const target of batch.merge_requests) (this.merge_requests ??=   new Set()).add(target);
				batch.merge_requests.clear();
			}
			for (const [source, entry] of batch.current) {
				if (!this.previous.has(source)) {
					const previous = batch.previous.get(source);
					if (previous) this.previous.set(source, previous);
				}
				this.current.set(source, entry);
			}
			for (const [reaction, record] of batch.records ?? []) if ((reaction.f & 16) === 0) {
				var replaced = this.records?.get(reaction);
				(this.records ??=   new Map()).set(reaction, record);
				batch.records?.delete(reaction);
				abort_record(reaction, replaced);
			}
			if (batch.#decremented.length > 0) {
				for (const effect of batch.#decremented) this.#decremented.push(effect);
				batch.#decremented.length = 0;
			}
			if (batch.#unprocessed !== null) {
				for (const [effect, status] of batch.#unprocessed) this.#add_dirty_effect(effect, status);
				batch.#unprocessed.clear();
			}
			const discard = () => batch.discard();
			this.oncommit(discard);
			this.ondiscard(discard);
			batch.merged = this;
			batch.#unlink();
		}

		#add_dirty_effect(effect, status) {
			if (status === 2048 || this.#unprocessed?.get(effect) !== 2048) (this.#unprocessed ??=   new Map()).set(effect, status);
		}

		#defer_effects(effects) {
			for (var i = 0; i < effects.length; i += 1) {
				var effect = effects[i];
				var status = effect.f & (DIRTY | MAYBE_DIRTY);
				if (status !== 0) {
					this.#add_dirty_effect(effect, effect.dv === null ? MAYBE_DIRTY : status);
					set_signal_status(effect, 0);
				}
			}
		}

		capture(source, value, same, error = false, updated_during_traversal = null) {
			var previous = this.previous.get(source);
			var later = later_writer(this, source);
			if (previous === void 0) {
				previous = later?.previous.get(source);
				if (previous === void 0 && (source.v !== UNINITIALIZED || (source.f & 4194306) === 0)) previous = {
					v: source.v,
					wv: source.wv,
					e: (source.f & ERROR_VALUE) !== 0,
					assigned: (source.f & ASSIGNED) !== 0
				};
				if (previous !== void 0) this.previous.set(source, previous);
			}
			if (is_destroying_effect) teardown_write(source);
			else if (previous !== void 0) {
				teardown_context?.reverted_values.set(source, previous);
				teardown_context?.derived_cache?.clear();
			}

			var entry = {
				v: value,
				wv: same ? source.wv : increment_write_version(),
				e: error,
				assigned: (source.f & 2) !== 0,
				async: (source.f & ASYNC) !== 0
			};
			this.current.set(source, entry);
			if (is_flushing_effects) (captured_writes ??=   new Set()).add(source);
			batch_values?.set(source, entry);
			if (same) invalidate_derived_checks();
			view_cache?.delete(
				source

			);
			if (!this.is_fork && later !== null) later.previous.set(source, entry);
			if (!this.is_fork && !same && later === null) apply(source, entry);
			if (!same) {
				mark_version++;
				this.mark(source, DIRTY, updated_during_traversal);
				if (dev_fallback_default && eager_effects_used && eager_effects.size > 0 && eager_effects_deferred === 0) flush_eager_effects();
			}
		}
		deactivate() {
			current_batch = processing_batch = view_batch = null;
		}
		flush() {
			var context = push_teardown_context(this.previous);
			try {
				this.#process();
			} finally {
				flush_count = 0;
				last_scheduled_effect = null;
				collected_effects = null;
				legacy_updates = null;
				teardown_context = context.parent;
				this.deactivate();
				if (dev_fallback_default) {
					for (const source of source_stacks) source.updated = null;
					source_stacks.clear();
				}
			}
		}
		discard() {
			this.#run_callbacks(this.#discard_callbacks);
			this.#unlink();
			this.#deferred?.resolve();
		}
		#commit() {}

		commit_writes() {}

		increment(effect) {}

		decrement(effect) {}

		oncommit(fn) {
			(this.#commit_callbacks ??=   new Map()).set(fn, eager_block_writes?.size ? eager_block_writes : null);
		}

		ondiscard(fn) {
			(this.#discard_callbacks ??=   new Map()).set(fn, eager_block_writes?.size ? eager_block_writes : null);
		}

		#run_callbacks(callbacks) {
			if (callbacks === null || callbacks.size === 0) return;
			untrack(() => {
				for (const [fn, writes] of callbacks) {
					if (writes === null) {
						fn(this);
						continue;
					}
					var context = push_teardown_context();
					for (const [source, write] of writes) if (context.reverted_values.has(source)) context.reverted_values.set(source, write);
					try {
						fn(this);
					} finally {
						teardown_context = context.parent;
					}
				}
			});
			callbacks.clear();
		}
		settled() {
			return (this.#deferred ??= deferred()).promise;
		}
		static ensure() {
			if (current_batch === null) {
				const batch = current_batch = new Batch();
				if (processing_batch === null && !is_flushing_sync) queue_micro_task(() => {
					if (!batch.started) batch.flush();
				});
			}
			return current_batch;
		}

		activate() {
			current_batch = this;
			view_batch = this;
			if (last_processed !== this.id) last_processed = null;
		}

		with_view(fn) {
			if (view_batch === this) return fn();
			return in_real_world(() => {
				this.activate();
				return fn();
			});
		}

		get_record(reaction) {
			return this.records?.get(reaction);
		}

		mark(signal, status, updated_during_traversal = null) {
			var reactions = signal.reactions;
			if (reactions === null) return;
			var runes = is_runes();
			var length = reactions.length;
			for (var i = 0; i < length; i++) {
				var reaction = reactions[i];
				var flags = reaction.f;
				if (!runes && reaction === active_effect) continue;
				var not_dirty = (flags & DIRTY) === 0;
				if (eager_effects_used && (flags & 131072) !== 0) {
					if (!this.is_fork) {
						if (not_dirty) set_signal_status(reaction, status);
						var eager =   (reaction);
						if (dev_fallback_default && eager.fn !== null) eager_effects.add(eager);
						else {
							if (eager_updates.size === 0) queue_micro_task(eager_flush);
							eager_updates.set(eager, this);
						}
					}
				} else if ((flags & 2) !== 0) {
					if (not_dirty) set_signal_status(reaction, status);
					var derived =   (reaction);
					view_cache?.delete(derived);
					if (derived.mv !== mark_version) {
						derived.mv = mark_version;
						this.mark(derived, MAYBE_DIRTY, updated_during_traversal);
					}
				} else if (not_dirty) {
					var effect =   (reaction);
					if ((flags & 16) !== 0 && eager_block_effects !== null) {
						set_signal_status(effect, status);
						eager_block_effects.add(effect);
					}
					if (updated_during_traversal !== null) {
						set_signal_status(effect, status);
						updated_during_traversal.push(effect);
					} else this.schedule(effect, status);
				}
			}
		}

		schedule(effect, status) {
			last_scheduled_effect = effect;
			if (processing_batch === this || !this.started && !this.is_fork && effect === active_reaction) {
				this.#add(effect, status);
				return;
			}
			if (!this.started && !this.is_fork && this.prev === null && this.next === null && view_batch === null) {
				this.#add(effect, status);
				return;
			}
			if ((effect.f & 2097152) === 0) status = MAYBE_DIRTY;
			this.#add_dirty_effect(effect, status);
		}

		#add(effect, status) {
			if ((effect.f & 2048) === 0) set_signal_status(effect, status);
			this.#scheduled.push(effect);
		}

		#release_records(commit = false) {
			var records = this.records;
			if (records === null) return;
			this.records = null;
			for (const [reaction, record] of records) {
				if ((reaction.f & 16386) === 0) {
					if (commit && true) promote_record(reaction, record);
					prune_edges(reaction);
				}
				abort_record(reaction, record);
			}
		}

		#move_to_front() {}
		#unlink() {
			if (!this.linked) return;
			var prev = this.prev;
			var next = this.next;
			if (prev === null) first_batch = next;
			else prev.next = next;
			if (next === null) last_batch = prev;
			else next.prev = prev;
			this.linked = false;
			this.#release_records();
		}
	};

	function is_flush_blocked() {
		var reaction = active_reaction ?? active_effect;
		while (reaction !== null && (reaction.f & 64) !== 0) reaction =   reaction.parent;
		return reaction !== null || collected_effects !== null || current_runner !== null || current_batch?.is_fork || is_destroying_effect;
	}

	function flushSync(fn) {
		if ((dev_fallback_default || false) && is_flush_blocked()) {
			if (dev_fallback_default) flush_sync_ignored();
		}
		return flush_sync(fn);
	}

	function flush_sync(fn) {
		var was_flushing_sync = is_flushing_sync;
		var previous_view_batch = view_batch !== current_batch ? view_batch : null;
		is_flushing_sync = true;
		try {
			var result;
			if (fn) {
				flush_sync();
				result = fn();
			}
			while (true) {
				flush_tasks();
				if (current_batch === null) return result  ;
				current_batch.flush();
			}
		} finally {
			is_flushing_sync = was_flushing_sync;
			view_batch = previous_view_batch;
		}
	}
	function infinite_loop_guard() {
		if (dev_fallback_default) {
			var updates =   new Map();
			for (const source of   current_batch.current.keys()) for (const [stack, update] of source.updated ?? []) {
				var entry = updates.get(stack);
				if (!entry) {
					entry = {
						error: update.error,
						count: 0
					};
					updates.set(stack, entry);
				}
				entry.count += update.count;
			}
			for (const update of updates.values()) if (update.error) console.error(update.error);
		}
		try {
			effect_update_depth_exceeded();
		} catch (error) {
			if (dev_fallback_default) define_property(error, "stack", { value: "" });
			invoke_error_boundary(error, last_scheduled_effect);
		}
	}
	var is_flushing_effects = false;

	var captured_writes = null;

	var eager_block_effects = null;

	var eager_block_writes = null;

	function defer_if_pending(effect) {
		if ((effect.f & 32772) !== 4) return false;
		for (var boundary = effect.b; boundary !== null; boundary = boundary.parent) if (boundary.is_pending) {
			boundary.defer_effect(effect);
			return true;
		}
		return false;
	}

	function flush_queued_effects(effects, earlier_writes = null) {
		var length = effects.length;
		if (length === 0) return earlier_writes;
		var i = 0;
		while (i < length) {
			var effect = effects[i++];
			if ((effect.f & 24576) === 0 && !current_batch?.is_skipped(effect) && !defer_if_pending(effect) && is_dirty(effect)) {
				eager_block_effects =   new Set();
				var version = write_version;
				update_effect(effect);
				if (effect.edges === null && effect.first === null && effect.nodes === null && effect.teardown === null && effect.ac === null) unlink_effect(effect);
				if (eager_block_effects?.size > 0) {
					var previous_teardown_context = teardown_context;
					if (earlier_writes !== null) push_teardown_context(earlier_writes);
					var previous_eager_block_writes = eager_block_writes;
					eager_block_writes = new Map(earlier_writes);
					try {
						for (const e of eager_block_effects) {
							if ((e.f & 24576) !== 0 || current_batch?.is_skipped(e)) continue;

							const ordered_effects = [e];
							let ancestor = e.parent;
							while (ancestor !== null) {
								if (eager_block_effects.has(ancestor)) {
									eager_block_effects.delete(ancestor);
									ordered_effects.push(ancestor);
								}
								ancestor = ancestor.parent;
							}
							for (let j = ordered_effects.length - 1; j >= 0; j--) {
								const e = ordered_effects[j];
								if ((e.f & 24576) !== 0 || current_batch?.is_skipped(e)) continue;
								update_effect(e);
							}
						}
					} finally {
						eager_block_writes = previous_eager_block_writes;
						eager_block_effects?.clear();
						teardown_context = previous_teardown_context;
					}
				}
				if (write_version !== version && current_batch !== null && captured_writes !== null) for (const value of captured_writes) {
					var write = current_batch.current.get(value);
					if (write !== void 0 && write.wv > version) (earlier_writes ??=   new Map()).set(value, write);
				}
			}
			captured_writes?.clear();
		}
		eager_block_effects = null;
		return earlier_writes;
	}

	function later_writer(batch, source) {
		var later = batch.next;
		while (later !== null && (later.is_fork || !later.current.has(source))) later = later.next;
		return later;
	}

	function apply(source, entry) {
		invalidate_derived_checks();
		source.v = entry.v;
		source.wv = entry.wv;
		source.f = entry.e ? source.f | ERROR_VALUE : source.f & ~ERROR_VALUE;
		if ((source.f & 2) !== 0) {
			source.f |= ASSIGNED;
			update_derived_status(
				source

			);
		}
	}

	var eager_updates =   new Map();
	var speculating = false;

	var eager_fallback = null;
	function eager_flush() {
		flushSync(() => {
			const updates = eager_updates;
			eager_updates =   new Map();
			for (const [effect, origin] of updates) {
				const version =   (version_map.get(effect));
				if ((effect.f & 16384) !== 0) continue;
				if ((effect.f & 10240) === 0) {
					if ((effect.f & 4096) === 0) set_signal_status(effect, MAYBE_DIRTY);
					if (is_dirty(effect) === false) continue;
				}
				increment(version);
			}
		});
	}

	var version_map =   new WeakMap();

	var is_eager = false;

	function in_real_world(fn) {
		var previous_view_batch = view_batch;
		view_batch = null;
		try {
			return fn();
		} finally {
			view_batch = previous_view_batch;
		}
	}

	function reset_branch(effect, min_version) {
		if (min_version !== 0 && (effect.f & 32) !== 0 && effect.wv < min_version) return;
		set_signal_status(effect, 0);
		var e = effect.first;
		while (e !== null) {
			reset_branch(e, min_version);
			e = e.next;
		}
	}

	function tag(source, label) {
		source.label = label;
		tag_proxy(source.v, label);
		return source;
	}

	function tag_proxy(value, label) {

		var update_path;
		try {
			update_path = value?.[PROXY_PATH_SYMBOL];
		} catch {
			return value;
		}
		update_path?.call(value, label);
		return value;
	}

	var eager_effects =   new Set();

	function set_eager_effects(v) {
		eager_effects = v;
	}
	var eager_effects_deferred = 0;
	function defer_eager_effects() {
		eager_effects_deferred++;
	}
	function flush_deferred_eager_effects() {
		if (--eager_effects_deferred === 0 && eager_effects.size > 0) flush_eager_effects();
	}

	function source(v, stack) {
		return {
			f: 0,
			v,
			reactions: null,
			equals,
			rv: 0,
			wv: 0
		};
	}

	function state(v, stack) {
		const s = source(v, stack);
		push_reaction_value(s);
		return s;
	}

	function mutable_source(initial_value, immutable = false, trackable = true) {
		const s = source(initial_value);
		if (!immutable) s.equals = safe_equals;
		return s;
	}

	function check_mutation(source) {
		if (active_reaction === null) return;
		var flags = eager_fallback && active_reaction === eager_fallback ? EAGER_EFFECT : active_reaction.f;
		if (((flags & 131072) !== 0 || !untracking && (flags & 4194322) !== 0) && is_runes() && (current_sources === null || !current_sources.has(source))) state_unsafe_mutation();
	}

	function set(source, value, should_proxy = false) {
		check_mutation(source);
		return unchecked_set(source, value, should_proxy);
	}

	function unchecked_set(source, value, should_proxy = false) {
		let new_value = should_proxy ? proxy(value) : value;
		if (dev_fallback_default) tag_proxy(
			new_value  ,
			source.label
		);
		return internal_set(source, new_value, legacy_updates);
	}

	function set_number(source, value) {
		check_mutation(source);
		return internal_set(source, value, legacy_updates);
	}

	function internal_set(source, value, updated_during_traversal = null) {
		var same = source.equals(value) && (source.f & 8388608) === 0;
		var entry = batch_values?.get(source);
		if (!same || entry !== void 0 && (entry.e || !source.equals.call(entry, value))) {
			var batch = Batch.ensure();
			if ((source.f & 67110914) === 2050) execute_derived(
				source

			);
			batch.capture(source, value, same, false, updated_during_traversal);
			if (dev_fallback_default) {
				if (active_effect !== null) {
					source.updated ??=   new Map();
					source_stacks.add(source);
					const count = (source.updated.get("")?.count ?? 0) + 1;
					source.updated.set("", {
						error  : null,
						count
					});
					if (count > 5) {
						const error = get_error("updated at");
						if (error !== null) {
							let entry = source.updated.get(error.stack);
							if (!entry) {
								entry = {
									error,
									count: 0
								};
								source.updated.set(error.stack, entry);
							}
							entry.count++;
						}
					}
				}
				if (active_effect !== null) source.set_during_effect = true;
			}
			if (is_runes() && active_effect !== null && (active_effect.f & 6240) === 0) record_write(source);
		} else if (is_destroying_effect) teardown_write(source);
		return value;
	}
	function flush_eager_effects() {
		in_real_world(run_eager_effects);
	}
	function run_eager_effects() {
		for (const effect of eager_effects) {
			if ((effect.f & 6144) === 0) set_signal_status(effect, MAYBE_DIRTY);
			let dirty;
			try {
				dirty = is_dirty(effect);
			} catch {
				dirty = true;
			}
			if (dirty) update_effect(effect);
		}
		eager_effects.clear();
	}

	function update(source, d = 1) {
		var value = get(source);
		var result = d === 1 ? value++ : value--;
		set_number(source, value);
		return result;
	}

	function increment(source) {
		set_number(source, source.v + 1);
	}

	function unchecked_increment(source) {
		unchecked_set(source, source.v + 1);
	}

	var regex_is_valid_identifier = /^[a-zA-Z_$][a-zA-Z_$0-9]*$/;

	function observed_value(source) {
		return ((is_destroying_effect && !is_eager && source.wv <= teardown_version ? teardown_context?.reverted_values.get(source) : void 0) ?? batch_values?.get(source) ?? source).v;
	}

	function proxy(value) {
		if (typeof value !== "object" || value === null || STATE_SYMBOL in value || COMPONENT_SYMBOL in value) return value;
		const prototype = get_prototype_of(value);
		if (prototype !== object_prototype && prototype !== array_prototype) return value;

		var sources =   new Map();
		var is_proxied_array = is_array(value);
		var version =   state(0);
		var stack = null;
		var parent_version = update_version;

		var with_parent = (fn) => {
			if (update_version === parent_version) return fn();
			var reaction = active_reaction;
			var version = update_version;
			set_active_reaction(null);
			set_update_version(parent_version);
			var result = fn();
			set_active_reaction(reaction);
			set_update_version(version);
			return result;
		};
		var target =   (value);
		if (is_proxied_array) {
			sources.set("length",   state(

				value.length,
				stack
			));
			if (dev_fallback_default) target = inspectable_array(target);
		}

		var path = "";
		let updating = false;

		function update_path(new_path) {
			if (updating) return;
			updating = true;
			path = new_path;
			tag(version, `${path} version`);
			for (const [prop, source] of sources) tag(source, get_label(path, prop));
			updating = false;
		}

		var initial_source = (prop, descriptor) => with_parent(() => {
			var value = descriptor?.writable ? descriptor.value : UNINITIALIZED;
			var s =   state(value, stack);
			try {
				s.v = proxy(value);
			} catch {}
			if (dev_fallback_default) tag(s, get_label(path, prop));
			return s;
		});
		return new Proxy(target, {
			defineProperty(_, prop, descriptor) {
				if (!("value" in descriptor) || descriptor.configurable === false || descriptor.enumerable === false || descriptor.writable === false) state_descriptors_fixed();
				check_mutation(version);
				var s = sources.get(prop);
				if (s === void 0) with_parent(() => {
					var s =   state(descriptor.value, stack);
					sources.set(prop, s);
					if (dev_fallback_default && typeof prop === "string") tag(s, get_label(path, prop));
					return s;
				});
				else unchecked_set(s, descriptor.value, true);
				return true;
			},
			deleteProperty(target, prop) {
				check_mutation(version);
				var s = sources.get(prop);
				if (s === void 0) {
					var descriptor = get_descriptor(target, prop);
					if (descriptor === void 0) return true;
					s = initial_source(prop, descriptor);
					sources.set(prop, s);
				} else if (batch_value(s) === UNINITIALIZED) {
					if (is_destroying_effect) teardown_write(s, version);
					return true;
				}
				unchecked_set(s, UNINITIALIZED);
				unchecked_increment(version);
				return true;
			},
			get(target, prop, receiver) {
				if (prop === STATE_SYMBOL) return value;
				if (dev_fallback_default && prop === PROXY_PATH_SYMBOL) return update_path;
				var s = sources.get(prop);
				if (s === void 0) {
					var exists = prop in target;
					var descriptor = exists ? get_descriptor(target, prop) : void 0;
					if (!exists || descriptor?.writable || !descriptor && active_reaction !== null) {
						s = with_parent(() => {
							var s =   state(descriptor ? proxy(target[prop]) : UNINITIALIZED, stack);
							if (dev_fallback_default) tag(s, get_label(path, prop));
							return s;
						});
						sources.set(prop, s);
					}
				}
				if (s !== void 0) {
					var v = get(s);
					if (v !== UNINITIALIZED) return v;
					return Reflect.get(dev_fallback_default && is_proxied_array ? inspectable_prototype : prototype, prop, receiver);
				}
				return Reflect.get(target, prop, receiver);
			},
			getOwnPropertyDescriptor(target, prop) {
				this.has?.(target, prop);
				var descriptor = Reflect.getOwnPropertyDescriptor(target, prop);
				var s = sources.get(prop);
				if (s === void 0 && descriptor === void 0 && active_reaction !== null) {
					s = initial_source(prop, descriptor);
					sources.set(prop, s);
				}
				if (s !== void 0) {
					var value = get(s);
					if (value === UNINITIALIZED) return;
					if (descriptor && "value" in descriptor) descriptor.value = value;
					else return {
						enumerable: true,
						configurable: true,
						value,
						writable: true
					};
				}
				return descriptor;
			},
			has(target, prop) {
				if (prop === STATE_SYMBOL) return true;
				var s = sources.get(prop);
				var has = s === void 0 && Reflect.has(target, prop);
				if (s !== void 0 || (active_effect !== null || active_reaction !== null) && (!has || get_descriptor(target, prop)?.writable)) {
					if (s === void 0) {
						s = with_parent(() => {
							var s =   state(has ? proxy(target[prop]) : UNINITIALIZED, stack);
							if (dev_fallback_default) tag(s, get_label(path, prop));
							return s;
						});
						sources.set(prop, s);
					}
					return get(s) !== UNINITIALIZED || prop in prototype;
				}
				return has;
			},
			set(target, prop, value, receiver) {
				check_mutation(version);
				var s = sources.get(prop);
				var descriptor = get_descriptor(target, prop);
				var has = s === void 0 ? descriptor !== void 0 : batch_value(s) !== UNINITIALIZED;
				if (!has && descriptor === void 0 && prop in target) {
					if (!(get_descriptor(prototype, prop) ?? get_descriptor(object_prototype, prop))?.writable || !is_extensible(target)) return true;
				}
				if (is_proxied_array && prop === "length") for (var i = value; i < batch_value(
					s

				); i += 1) {
					var other_s = sources.get(i + "");
					if (other_s === void 0 && i in target) {
						other_s = initial_source(i + "", get_descriptor(target, i));
						sources.set(i + "", other_s);
					}
					if (other_s !== void 0) unchecked_set(other_s, UNINITIALIZED);
				}
				if (s === void 0) {
					if (!has || descriptor?.writable) {
						s = initial_source(prop, descriptor);
						unchecked_set(s, proxy(value));
						sources.set(prop, s);
					}
				} else {
					var p = with_parent(() => proxy(value));
					unchecked_set(s, p);
				}
				if (descriptor?.set) descriptor.set.call(receiver, value);
				if (!has) {
					if (is_proxied_array && typeof prop === "string") {
						var ls =   (sources.get("length"));
						var n = Number(prop);
						if (Number.isInteger(n) && n >= batch_value(ls)) unchecked_set(ls, n + 1);
					}
					unchecked_increment(version);
				}
				return true;
			},
			ownKeys(target) {
				get(version);
				var own_keys = Reflect.ownKeys(target).filter((key) => {
					var source = sources.get(key);
					return source === void 0 || observed_value(source) !== UNINITIALIZED;
				});
				for (var [key, source] of sources) if (observed_value(source) !== UNINITIALIZED && !has_own_property.call(target, key)) own_keys.push(key);
				return own_keys;
			},
			setPrototypeOf() {
				state_prototype_fixed();
			}
		});
	}

	function get_label(path, prop) {
		if (typeof prop === "symbol") return `${path}[Symbol(${prop.description ?? ""})]`;
		if (regex_is_valid_identifier.test(prop)) return `${path}.${prop}`;
		return /^\d+$/.test(prop) ? `${path}[${prop}]` : `${path}['${prop}']`;
	}

	function get_proxied_value(value) {
		try {
			if (value !== null && typeof value === "object" && STATE_SYMBOL in value) return value[STATE_SYMBOL];
		} catch {}
		return value;
	}

	function is(a, b) {
		return Object.is(get_proxied_value(a), get_proxied_value(b));
	}
	var inspectable_prototype = dev_fallback_default ? inspectable_array(array_prototype) : array_prototype;
	var ARRAY_MUTATING_METHODS =   new Set([
		"copyWithin",
		"fill",
		"pop",
		"push",
		"reverse",
		"shift",
		"sort",
		"splice",
		"unshift"
	]);

	function inspectable_array(array) {
		return new Proxy(array, { get(target, prop, receiver) {
			var value = Reflect.get(target, prop, receiver);
			if (!ARRAY_MUTATING_METHODS.has(
				prop

			)) return value;

			return function(...args) {
				defer_eager_effects();
				try {
					return value.apply(this, args);
				} finally {
					flush_deferred_eager_effects();
				}
			};
		} });
	}

	function init_array_prototype_warnings() {
		const array_prototype = Array.prototype;
		const cleanup = Array.__svelte_cleanup;
		if (cleanup) cleanup();
		const { indexOf, lastIndexOf, includes } = array_prototype;
		array_prototype.indexOf = function(item, from_index) {
			const index = indexOf.call(this, item, from_index);
			if (index === -1) {
				for (let i = from_index ?? 0; i < this.length; i += 1) if (get_proxied_value(this[i]) === item) {
					state_proxy_equality_mismatch({ operator: "array.indexOf(...)" });
					break;
				}
			}
			return index;
		};
		array_prototype.lastIndexOf = function(item, from_index) {
			const index = lastIndexOf.call(this, item, from_index ?? this.length - 1);
			if (index === -1) {
				for (let i = 0; i <= (from_index ?? this.length - 1); i += 1) if (get_proxied_value(this[i]) === item) {
					state_proxy_equality_mismatch({ operator: "array.lastIndexOf(...)" });
					break;
				}
			}
			return index;
		};
		array_prototype.includes = function(item, from_index) {
			const has = includes.call(this, item, from_index);
			if (!has) {
				for (let i = 0; i < this.length; i += 1) if (get_proxied_value(this[i]) === item) {
					state_proxy_equality_mismatch({ operator: "array.includes(...)" });
					break;
				}
			}
			return has;
		};
		Array.__svelte_cleanup = () => {
			array_prototype.indexOf = indexOf;
			array_prototype.lastIndexOf = lastIndexOf;
			array_prototype.includes = includes;
		};
	}

	var $window;

	var $document;

	var is_firefox;

	var first_child_getter = invalid_bundler_config;

	var next_sibling_getter = invalid_bundler_config;

	function init_operations() {
		if ($window !== void 0) return;
		$window = window;
		$document = document;
		var element_prototype = Element.prototype;
		var node_prototype = Node.prototype;
		var text_prototype = Text.prototype;
		first_child_getter = get_descriptor(node_prototype, "firstChild").get;
		next_sibling_getter = get_descriptor(node_prototype, "nextSibling").get;
		if (is_extensible(element_prototype)) {
			  element_prototype[CLASS_CACHE] = void 0;
			  element_prototype[ATTRIBUTES_CACHE] = null;
			  element_prototype[STYLE_CACHE] = void 0;
			element_prototype.__e = void 0;
		}
		if (is_extensible(text_prototype))
   text_prototype[TEXT_CACHE] = void 0;
		if (dev_fallback_default) {
			is_firefox = /Firefox/.test(navigator.userAgent);
			define_property(element_prototype, "__svelte_meta", {
				value: null,
				enumerable: false,
				writable: true,
				configurable: true
			});
			init_array_prototype_warnings();
		}
	}

	function create_text(value) {
		if (current_renderer) return current_renderer.createText(value)  ;
		return document.createTextNode(value);
	}

	function create_hydration_text() {
		if (current_renderer) return current_renderer.createText("")  ;
		return document.createTextNode("");
	}

	function create_anchor() {
		if (current_renderer) return current_renderer.createComment("")  ;
		return document.createTextNode("");
	}

	function get_first_child(node) {
		if (current_renderer) return current_renderer.getFirstChild(node)  ;
		return first_child_getter.call(node)  ;
	}

	function get_next_sibling(node) {
		if (current_renderer) return current_renderer.getNextSibling(node)  ;
		return next_sibling_getter.call(node)  ;
	}

	function child(node, is_text) {
		if (!hydrating) return   get_first_child(node);
		var child =   get_first_child(hydrate_node);
		if (child === null) child =   (append_child(hydrate_node, create_hydration_text()));
		else if (is_text && node_type(child) !== 3) {
			var text = create_hydration_text();
			insert_before(child, text);
			set_hydrate_node(text);
			return text;
		}
		if (is_text) merge_text_nodes(
			child

		);
		set_hydrate_node(child);
		return child;
	}

	function first_child(node, is_text = false) {
		if (!hydrating) {
			var first =   get_first_child(node);
			if (is_comment(first) && get_node_value(first) === "") return   get_next_sibling(first);
			return first;
		}
		if (is_text) {
			if (node_type(hydrate_node) !== 3) {
				var text = create_hydration_text();
				if (hydrate_node) insert_before(hydrate_node, text);
				set_hydrate_node(text);
				return text;
			}
			merge_text_nodes(
				hydrate_node

			);
		}
		return hydrate_node;
	}

	function only_child(node, is_text = false) {
		if (!hydrating) return   get_first_child(node);
		var first = child(node, is_text);
		reset(node);
		return first;
	}

	function sibling(node, count = 1, is_text = false) {
		let next_sibling = hydrating ? hydrate_node : node;
		var last_sibling;
		while (count--) {
			last_sibling = next_sibling;
			next_sibling =   (  get_next_sibling(next_sibling));
		}
		if (!hydrating) return next_sibling;
		if (is_text) {
			if (node_type(next_sibling) !== 3) {
				var text = create_hydration_text();
				if (next_sibling === null) {
					if (last_sibling) insert_after(last_sibling, text);
				} else insert_before(next_sibling, text);
				set_hydrate_node(text);
				return text;
			}
			merge_text_nodes(
				next_sibling

			);
		}
		set_hydrate_node(next_sibling);
		return next_sibling;
	}

	function clear_text_content(node) {
		if (current_renderer) {
			var child = current_renderer.getFirstChild(node);
			while (child !== null) {
				var next = current_renderer.getNextSibling(child);
				current_renderer.remove(child);
				child = next;
			}
			return;
		}
		node.textContent = "";
	}

	function should_defer_append() {
		if (eager_block_writes === null) return false;
		return ((  active_effect.f) & REACTION_RAN) !== 0;
	}

	function create_element(tag, namespace, is) {
		if (current_renderer) return current_renderer.createElement(tag);
		if (namespace == null || namespace === "http://www.w3.org/1999/xhtml") return is ? document.createElement(tag, { is }) : document.createElement(tag)  ;
		return is ? document.createElementNS(namespace, tag, { is }) : document.createElementNS(namespace, tag)  ;
	}
	function create_fragment() {
		if (current_renderer) return current_renderer.createFragment()  ;
		return document.createDocumentFragment();
	}

	function create_comment(data = "") {
		if (current_renderer) return current_renderer.createComment(data)  ;
		return document.createComment(data);
	}

	function set_attribute$1(element, key, value = "") {
		if (current_renderer) {
			current_renderer.setAttribute(element, key, value);
			return;
		}
		if (key.startsWith("xlink:")) {
			element.setAttributeNS("http://www.w3.org/1999/xlink", key, value);
			return;
		}
		return element.setAttribute(key, value);
	}

	function merge_text_nodes(text) {
		if (current_renderer) return;
		if (  text.nodeValue.length < 65536) return;
		let next = text.nextSibling;
		while (next !== null && node_type(next) === 3) {
			next.remove();
			  text.nodeValue +=   (next.nodeValue);
			next = text.nextSibling;
		}
	}

	function is_comment(node) {
		if (current_renderer) return !!node && node_type(node) === 8;
		return node instanceof Comment;
	}

	function node_type(node) {
		if (node == null) return void 0;
		if (current_renderer) return CUSTOM_RENDERER_NODE_TYPE_MAP[current_renderer.getNodeType(node)];
		return node.nodeType;
	}

	function node_name(node) {
		if (current_renderer) return "";
		return node.nodeName;
	}

	function get_last_child(node) {
		if (current_renderer) return current_renderer.getLastChild(node)  ;
		return node.lastChild  ;
	}

	function get_parent_node(node) {
		if (current_renderer) return current_renderer.getParent(node)  ;
		return node.parentNode  ;
	}

	function append_child(parent, child) {
		if (current_renderer) {
			current_renderer.insert(parent, child, null);
			return child;
		}
		return parent.appendChild(child);
	}

	function insert_before(ref_node, new_node) {
		if (current_renderer) {
			var parent = current_renderer.getParent(ref_node);
			current_renderer.insert(parent, new_node, ref_node);
			return;
		}
		ref_node.before(new_node);
	}

	function insert_after(ref_node, new_node) {
		if (current_renderer) {
			var parent = current_renderer.getParent(ref_node);
			var next = current_renderer.getNextSibling(ref_node);
			current_renderer.insert(parent, new_node, next);
			return;
		}
		ref_node.after(new_node);
	}

	function remove_node(node) {
		if (current_renderer) {
			current_renderer.remove(node);
			return;
		}
		node.remove();
	}

	function remove_child(parent, child) {
		if (current_renderer) {
			current_renderer.remove(child);
			return child;
		}
		return parent.removeChild(child)  ;
	}

	function set_node_value(node, value) {
		if (current_renderer) {
			current_renderer.setText(node, value);
			return;
		}
		node.nodeValue = value;
	}

	function get_node_value(node) {
		if (current_renderer) return current_renderer.getText(node);
		return node.nodeValue;
	}

	function set_renderer_property(renderer, element, name, value) {
		if (value == null) renderer.removeAttribute(element, name);
		else renderer.setAttribute(element, name, value);
	}

	function set_element_value(element, value) {
		if (current_renderer) {
			set_renderer_property(current_renderer, element, "value", value);
			return;
		}
		element.value = value ?? "";
	}

	function set_element_checked(element, checked) {
		if (current_renderer) {
			set_renderer_property(current_renderer, element, "checked", checked);
			return;
		}
		element.checked = checked;
	}

	function set_element_default_value(element, value) {
		if (current_renderer) {
			set_renderer_property(current_renderer, element, "defaultValue", value);
			return;
		}
		const existing_value = element.value;
		element.defaultValue = value;
		element.value = existing_value;
	}

	function set_element_default_checked(element, checked) {
		if (current_renderer) {
			set_renderer_property(current_renderer, element, "defaultChecked", checked);
			return;
		}
		const existing_value = element.checked;
		element.defaultChecked = checked;
		element.checked = existing_value;
	}

	function get_attribute(element, name) {
		if (current_renderer) return current_renderer.getAttribute(element, name);
		return element.getAttribute(name);
	}

	function remove_attribute(element, name) {
		if (current_renderer) {
			current_renderer.removeAttribute(element, name);
			return;
		}
		element.removeAttribute(name);
	}

	function has_attribute(element, name) {
		if (current_renderer) return current_renderer.hasAttribute(element, name);
		return element.hasAttribute(name);
	}

	function import_node(node, deep) {
		if (current_renderer) custom_renderer_unsupported_operation({ operation: "importNode" });
		return document.importNode(node, deep);
	}

	function add_event_listener(target, type, handler, options) {
		if (current_renderer) {
			current_renderer.addEventListener(target, type, handler, options);
			return;
		}
		target.addEventListener(type, handler, options);
	}

	function remove_event_listener(target, type, handler, options) {
		if (current_renderer) {
			current_renderer.removeEventListener(target, type, handler, options);
			return;
		}
		target.removeEventListener(type, handler, options);
	}

	function dispatch_event(target, event) {
		if (current_renderer) custom_renderer_unsupported_operation({ operation: "dispatchEvent" });
		return target.dispatchEvent(event);
	}

	function style_set_property(element, property, value, priority) {
		element.style.setProperty(property, value, priority);
	}

	function style_remove_property(element, property) {
		element.style.removeProperty(property);
	}

	function set_css_text(element, value) {
		if (current_renderer) {
			current_renderer.setAttribute(element, "style", value);
			return;
		}
		element.style.cssText = value;
	}

	function class_list_toggle(element, name, force) {
		element.classList.toggle(name, force);
	}

	var adjustments =   new WeakMap();

	function handle_error(error) {
		var effect = active_effect;
		if (effect === null) return error;
		if (dev_fallback_default && error instanceof Error && !adjustments.has(error)) adjustments.set(error, get_adjustments(error, effect));
		if ((effect.f & 32768) === 0 && (effect.f & 4) === 0) {
			if (dev_fallback_default && !effect.parent && error instanceof Error) apply_adjustments(error);
			throw error;
		}
		invoke_error_boundary(error, effect);
	}

	function invoke_error_boundary(error, effect) {
		if (error === HYDRATION_ERROR) throw error;
		if (effect !== null && (effect.f & 16384) !== 0) return;
		while (effect !== null) {
			if ((effect.f & 128) !== 0 && (effect.f & 33570816) === 0) {
				if ((effect.f & 32768) === 0) throw error;
				try {
					  effect.b.error(error);
					return;
				} catch (e) {
					error = e;
				}
			}
			effect = effect.parent;
		}
		if (dev_fallback_default && error instanceof Error) apply_adjustments(error);
		throw error;
	}

	function get_adjustments(error, effect) {
		const message_descriptor = get_descriptor(error, "message");
		if (message_descriptor && !message_descriptor.configurable) return;
		var indent = is_firefox ? "  " : "	";
		var component_stack = `\n${indent}in ${effect.fn?.name || "<unknown>"}`;
		var context = effect.ctx;
		while (context !== null) {
			component_stack += `\n${indent}in ${context.function?.[FILENAME].split("/").pop()}`;
			context = context.p;
		}
		return {
			message: error.message + `\n${component_stack}\n`,
			stack: error.stack?.split("\n").filter((line) => !line.includes("svelte/src/internal")).join("\n")
		};
	}

	function apply_adjustments(error) {
		const adjusted = adjustments.get(error);
		if (adjusted) {
			define_property(error, "message", { value: adjusted.message });
			define_property(error, "stack", { value: adjusted.stack });
		}
	}

	function validate_effect(rune) {
		if (active_effect === null) {
			if (active_reaction === null) effect_orphan({ rune });
			effect_in_unowned_derived();
		}
		if (is_destroying_effect) effect_in_teardown({ rune });
	}

	function push_effect(effect, parent_effect) {
		var parent_last = parent_effect.last;
		if (parent_last === null) parent_effect.last = parent_effect.first = effect;
		else {
			parent_last.next = effect;
			effect.prev = parent_last;
			parent_effect.last = effect;
		}
	}

	function create_effect(type, fn) {
		var parent = active_effect;
		if (dev_fallback_default) while (parent !== null && (parent.f & 131072) !== 0) parent = parent.parent;
		if (parent !== null && (parent.f & 8192) !== 0) type |= INERT;

		var effect = {
			ctx: component_context,
			deps: null,
			dv: null,
			edges: null,
			nodes: null,
			f: type | DIRTY | 512,
			first: null,
			fn,
			last: null,
			next: null,
			parent,
			b: parent && parent.b,
			prev: null,
			teardown: null,
			wv: 0,
			ac: null,
			r: current_renderer
		};
		if (dev_fallback_default) effect.component_function = dev_current_component_function;

		var e = effect;
		if ((type & 4) !== 0) {
			if (collected_effects !== null) collected_effects.push(effect);
			else Batch.ensure().schedule(effect, DIRTY);
		} else if (fn !== null) {
			try {
				update_effect(effect);
			} catch (e) {
				destroy_effect(effect);
				throw e;
			}
			if (e.edges === null && e.teardown === null && e.nodes === null && e.first === e.last && (e.f & 524288) === 0) {
				e = e.first;
				if ((type & 16) !== 0 && (type & 65536) !== 0 && e !== null) e.f |= EFFECT_TRANSPARENT;
			}
		}
		if (e !== null) {
			e.parent = parent;
			if (parent !== null) push_effect(e, parent);
			if (active_reaction !== null && (active_reaction.f & 2) !== 0 && (type & 64) === 0) {
				var derived =   (active_reaction);
				(derived.effects ??= []).push(e);
			}
		}
		return effect;
	}

	function effect_tracking() {
		return active_reaction !== null && !untracking;
	}

	function teardown(fn) {
		const effect = create_effect(0, null);
		set_signal_status(effect, 0);
		effect.teardown = fn;
		return effect;
	}

	function user_effect(fn) {
		validate_effect("$effect");
		if (dev_fallback_default) define_property(fn, "name", { value: "$effect" });
		var flags =   active_effect.f;
		if (!active_reaction && (flags & 32) !== 0 && component_context !== null && !component_context.i) {
			var context =   (component_context);
			(context.e ??= []).push(fn);
		} else return create_user_effect(fn);
	}

	function create_user_effect(fn) {
		return create_effect(4, fn);
	}

	function user_pre_effect(fn) {
		validate_effect("$effect.pre");
		if (dev_fallback_default) define_property(fn, "name", { value: "$effect.pre" });
		return create_effect(0, fn);
	}

	var eager_effects_used = false;

	function component_root(fn) {
		Batch.ensure();
		const effect = create_effect(64 | EFFECT_PRESERVED, fn);
		return (options = {}) => {
			return new Promise((fulfil) => {
				if (options.outro) pause_effect(effect, () => {
					destroy_effect(effect);
					fulfil(void 0);
				});
				else {
					destroy_effect(effect);
					fulfil(void 0);
				}
			});
		};
	}

	function effect(fn) {
		return create_effect(4, fn);
	}

	function render_effect(fn, flags = 0) {
		return create_effect(flags, fn);
	}

	function template_effect(fn, sync = [], async = [], blockers = []) {
		flatten(blockers, sync, async, (values) => {
			create_effect(0, () => {
				fn(...values.map(get));
			});
		});
	}

	function block(fn, flags = 0) {
		var effect = create_effect(16 | flags, fn);
		if (dev_fallback_default) effect.dev_stack = dev_stack;
		return effect;
	}

	function managed(fn, flags = 0) {
		var effect = create_effect(MANAGED_EFFECT | flags, fn);
		if (dev_fallback_default) effect.dev_stack = dev_stack;
		return effect;
	}

	function branch(fn) {
		return create_effect(32 | EFFECT_PRESERVED, fn);
	}

	function execute_effect_teardown(effect) {
		var teardown = effect.teardown;
		if (teardown !== null) {
			effect.teardown = null;
			const previously_destroying_effect = is_destroying_effect;
			const previous_teardown_version = teardown_version;
			const previous_teardown_context = teardown_context;
			const previous_reaction = active_reaction;
			set_is_destroying_effect(true);
			set_active_reaction(null);
			try {
				teardown.call(null);
			} catch (error) {
				invoke_error_boundary(error, effect.parent);
			} finally {
				set_is_destroying_effect(previously_destroying_effect, previous_teardown_version);
				set_teardown_context(previous_teardown_context);
				set_active_reaction(previous_reaction);
			}
		}
	}

	function destroy_effect_children(signal, remove_dom = false, after = null) {
		var effect = after === null ? signal.first : after.next;
		if (after === null) signal.first = signal.last = null;
		while (effect !== null) {
			abort_all(effect);
			var next = effect.next;
			if ((effect.f & 64) !== 0) {
				if (after !== null) unlink_effect(effect);
				detach_root_effect(effect);
			} else destroy_effect(effect, remove_dom);
			effect = next;
		}
	}

	function destroy_block_effect_children(signal) {
		var effect = signal.first;
		while (effect !== null) {
			var next = effect.next;
			if ((effect.f & 64) !== 0) {
				unlink_effect(effect);
				detach_root_effect(effect);
			} else if ((effect.f & 32) === 0) destroy_effect(effect);
			effect = next;
		}
	}

	function detach_root_effect(effect) {
		effect.parent = effect.prev = effect.next = null;
		enqueue_detached_root(effect);
	}

	function destroy_effect(effect, remove_dom = true) {
		var removed = false;
		if (remove_dom && effect.nodes !== null && effect.nodes.end !== null) {
			remove_effect_dom(
				effect.nodes.start  ,
				effect.nodes.end
			);
			removed = true;
		}
		effect.f |= DESTROYING;
		destroy_effect_children(effect, remove_dom && !removed);
		remove_reactions(effect);
		var transitions = effect.nodes && effect.nodes.t;
		if (transitions !== null) for (const transition of transitions) transition.stop();
		execute_effect_teardown(effect);
		effect.f ^= DESTROYING;
		effect.f |= DESTROYED;
		var parent = effect.parent;
		if (parent !== null && parent.first !== null) unlink_effect(effect);
		if (dev_fallback_default) effect.component_function = null;
		effect.next = effect.prev = effect.teardown = effect.ctx = effect.deps = effect.dv = effect.edges = effect.fn = effect.nodes = effect.ac = effect.b = effect.r = null;
	}

	function remove_effect_dom(node, end) {
		while (node !== null) {

			var next = node === end ? null :   get_next_sibling(node);
			remove_node(
				node

			);
			node = next;
		}
	}

	function unlink_effect(effect) {
		var parent = effect.parent;
		var prev = effect.prev;
		var next = effect.next;
		if (prev !== null) prev.next = next;
		if (next !== null) next.prev = prev;
		if (parent !== null) {
			if (parent.first === effect) parent.first = next;
			if (parent.last === effect) parent.last = prev;
		}
	}

	function pause_effect(effect, callback, destroy = true) {

		var transitions = [];
		effect.f |= 256;
		pause_children(effect, transitions, true);
		var fn = () => {
			if (destroy) destroy_effect(effect);
			if (callback) callback();
		};
		var remaining = transitions.length;
		if (remaining > 0) {
			var context = teardown_context;
			var check = () => {
				if (!--remaining) {
					var previous_context = teardown_context;
					try {
						if (context) {
							context.derived_cache?.clear();
							set_teardown_context(context);
						}
						fn();
					} finally {
						if (context) set_teardown_context(previous_context);
					}
				}
			};
			for (var transition of transitions) transition.out(check);
		} else fn();
	}

	function pause_children(effect, transitions, local) {
		if ((effect.f & 8192) !== 0) return;
		effect.f ^= INERT;
		var t = effect.nodes && effect.nodes.t;
		if (t !== null) {
			for (const transition of t) if (transition.is_global || local) transitions.push(transition);
		}
		var child = effect.first;
		while (child !== null) {
			var sibling = child.next;
			if ((child.f & 268435520) === 0) {
				var transparent = (child.f & 65536) !== 0 || (child.f & 32) !== 0 && (effect.f & 16) !== 0;
				pause_children(child, transitions, transparent ? local : false);
			}
			child = sibling;
		}
	}

	function resume_effect(effect) {
		if ((effect.f & 8448) === 0) return;
		var intro = (effect.f & EFFECT_OFFSCREEN) === 0;
		if (intro) effect.f &= -257;
		resume_children(effect, true, intro);
	}

	function resume_children(effect, local, intro) {
		effect.f &= ~INERT;
		if ((effect.f & 6144) !== 0) Batch.ensure().schedule(effect, MAYBE_DIRTY);
		var child = effect.first;
		while (child !== null) {
			var sibling = child.next;
			var transparent = (child.f & 65536) !== 0 || (child.f & 32) !== 0;
			if ((child.f & 268435776) === 0) resume_children(child, transparent ? local : false, intro);
			child = sibling;
		}
		var t = effect.nodes && effect.nodes.t;
		if (intro && t !== null) {
			for (const transition of t) if (transition.is_global || local) transition.in();
		}
	}

	function move_effect(effect, fragment) {
		if (!effect.nodes) return;

		var node = effect.nodes.start;
		var end = effect.nodes.end;
		while (node !== null) {

			var next = node === end ? null :   get_next_sibling(node);
			append_child(fragment, node);
			node = next;
		}
	}

	var captured_signals = null;

	function autofocus(dom, value) {
		if (value) {
			const body = document.body;
			dom.autofocus = true;
			queue_micro_task(() => {
				if (document.activeElement === body) dom.focus();
			});
		}
	}
	var listening_to_form_reset = false;
	function add_form_reset_listener() {
		if (!listening_to_form_reset) {
			listening_to_form_reset = true;
			add_event_listener(document, "reset", (evt) => {
				if (!(evt.target instanceof HTMLFormElement)) return;
				const form = evt.target;
				Promise.resolve().then(function callback() {
					if (evt.eventPhase !== Event.NONE) {
						setTimeout(callback);
						return;
					}
					if (!evt.defaultPrevented) {
						var elements =   (Reflect.get(HTMLFormElement.prototype, "elements", form));
						for (const e of elements)
   e[FORM_RESET_HANDLER]?.();
					}
				});
			}, { capture: true });
		}
	}

	function without_reactive_context(fn) {
		var previous_reaction = active_reaction;
		var previous_effect = active_effect;
		set_active_reaction(null);
		set_active_effect(null);
		try {
			return fn();
		} finally {
			set_active_reaction(previous_reaction);
			set_active_effect(previous_effect);
		}
	}

	function listen_to_event_and_reset_event(element, event, handler, on_reset = handler) {
		element.addEventListener(event, () => without_reactive_context(handler));
		const prev =   element[FORM_RESET_HANDLER];
		if (prev)
   element[FORM_RESET_HANDLER] = () => {
			prev();
			on_reset(true);
		};
		else
   element[FORM_RESET_HANDLER] = () => on_reset(true);
		add_form_reset_listener();
	}

	function is_selected(values, value) {
		return value !== null && typeof value === "object" ? values.some((item) => item === value || get_proxied_value(item) === value) : values.includes(value);
	}

	function proxy_selection(previous, values) {
		if (is_array(previous) && values.some((value) => value !== null && typeof value === "object")) {
			var proxies =   new Map();
			for (var item of previous) {
				var original = get_proxied_value(item);
				if (original !== item) proxies.set(original, item);
			}
			for (var i = 0; i < values.length; i++) values[i] = proxies.get(values[i]) ?? values[i];
		}
		return proxy(values);
	}

	var is_destroying_effect = false;

	var teardown_version = 0;

	function set_is_destroying_effect(value, version = write_version) {
		is_destroying_effect = value;
		teardown_version = version;
	}

	var teardown_run = {
		v: void 0,
		wv: 0,
		e: false,
		assigned: false
	};

	var active_reaction = null;

	var updating_reaction = null;
	var untracking = false;

	function set_active_reaction(reaction) {
		active_reaction = reaction;
	}

	var active_effect = null;

	function set_active_effect(effect) {
		active_effect = effect;
	}

	var current_sources = null;

	function push_reaction_value(value) {
		if (active_reaction !== null && ((active_reaction.f & 2097152) !== 0 || (active_reaction.f & 2) !== 0)) (current_sources ??=   new Set()).add(value);
	}

	var new_deps = null;

	var view_read_versions = null;

	var untracked_writes = null;

	function record_write(source) {
		if (updating_reaction !== null) (untracked_writes ??= []).push(source);
	}

	var write_version = 1;

	var read_stack = [];
	var read_start = 1;
	var read_end = 1;

	function get_skipped_deps() {
		return read_end - read_start - (new_deps === null ? 0 : new_deps.length);
	}
	var update_id = 0;
	var update_version = 0;

	function set_update_version(value) {
		update_version = value;
	}

	var checked_deps = 0;

	var derived_checks = null;

	var read_stamp = 0;

	var derived_checks_version = 0;
	function invalidate_derived_checks() {
		if (checked_deps !== 0 || batch_values !== null) {
			derived_checks?.clear();
			derived_checks_version++;
			read_stamp = next_mark_version();
		}
	}

	function end_derived_checks() {
		checked_deps = 0;
		derived_checks = null;
	}

	function increment_write_version(is_derived = false) {
		if (!is_derived) invalidate_derived_checks();
		return ++write_version;
	}

	function version_of(signal) {
		if (batch_values === null) {
			update_derived(signal);
			return signal.wv;
		}
		if ((signal.f & 2) !== 0) return get_view(
			signal

		).wv;
		return (batch_values.get(signal) ?? signal).wv;
	}

	function is_current(deps, dv, owner = null) {
		if (deps !== null) {
			if (checked_deps !== 0 && batch_values !== null) {
				checked_deps += dv.length;
				if (checked_deps > 1e5) derived_checks ??=   new Map();
			}
			for (var i = 0; i < dv.length; i++) {
				var version = version_of(deps[i]);
				if (is_destroyed(owner)) return true;
				if (version !== dv[i]) return false;
			}
		}
		return true;
	}

	function changed_since(deps, wv, owner = null, unchanged = null) {
		if (deps !== null) for (var i = 0; i < deps.length; i++) {
			if (is_destroyed(owner)) return false;
			var dep = deps[i];
			if ((dep.f & 2) === 0) {
				if (version_of(dep) > wv) return true;
				continue;
			}

			var run =   (dep);
			if (batch_values === null) update_derived(
				dep

			);
			else run = get_view(
				dep

			);
			if (is_destroyed(owner)) return false;
			if (run.wv > wv) {
				if (run === dep ? (dep.f & 67108864) !== 0 : !("dv" in run)) return true;
				if (unchanged === null) unchanged =   new Set();
				else if (unchanged.has(run)) continue;
				if (changed_since(

					run.deps,
					wv,
					owner,
					unchanged
				)) return true;
				unchanged.add(run);
			}
		}
		return false;
	}

	function run_of(reaction) {
		return (reaction.f & 4194320) !== 0 && view_batch?.get_record(reaction) || reaction;
	}

	function get_live_effect(reaction) {
		var effect = (reaction.f & 2) !== 0 ?   reaction.parent   : reaction;
		return is_destroyed(effect) ? null : effect;
	}

	function is_destroyed(effect) {
		return effect !== null && (effect.f & 16384) !== 0;
	}

	function is_dirty(reaction) {
		var flags = reaction.f;
		if ((flags & 6144) === 0) return false;
		if ((flags & 67110912) === 2048) return true;
		var owner = get_live_effect(reaction);
		if ((flags & 67108864) !== 0) {
			if (changed_since(reaction.deps, reaction.wv, owner)) return true;
		} else {
			var run = run_of(reaction);
			var deps = run.deps;
			var dv = run.dv;
			if (dv === null) return true;
			if (checked_deps !== 0 && (flags & 514) === 2 && batch_values === null) {
				var derived =   (reaction);
				var version = read_stamp;
				if (derived.mv === version) return false;
				if (!is_current(deps, dv, owner)) return true;
				if (version === read_stamp && !is_destroyed(owner)) derived.mv = version;
			} else if (!is_current(deps, dv, owner)) return true;
		}
		if (is_destroyed(owner)) return false;
		if ((flags & 512) !== 0) set_signal_status(reaction, 0);
		return false;
	}

	function schedule_possible_effect_self_invalidation(value, effect, version, status = DIRTY) {
		var reactions = value.reactions;
		if (reactions === null) return;
		if (current_sources !== null && current_sources.has(value)) return;
		for (var i = 0; i < reactions.length; i++) {
			var reaction = reactions[i];
			if ((reaction.f & 2) !== 0) {
				var derived =   (reaction);
				if (derived.mv === version) continue;
				derived.mv = version;
				schedule_possible_effect_self_invalidation(derived, effect, version, MAYBE_DIRTY);
			} else if (effect === reaction) Batch.ensure().schedule(effect, status);
		}
	}

	var abort_controller = null;

	var abort_signals_used = false;

	function abort_signal(controller) {
		if (abort_signals_used && controller) without_reactive_context(() => controller.abort(STALE_REACTION));
	}

	function abort_record(reaction, record, rerun = false) {
		if (!abort_signals_used || !record?.ac) return;
		for (var b = first_batch; b !== null; b = b.next) if (b.records?.get(reaction) === record && !(rerun && (b === view_batch || supersedes(current_batch, b)))) return;
		abort_signal(record.ac);
		record.ac = null;
	}

	function abort_replaced(reaction, flags) {
		var batch = current_batch;
		var is_derived = (flags & 2) !== 0;
		if (is_derived && is_destroying_effect && !is_eager) return;
		var real = batch === null || !batch.is_fork;
		abort_record(reaction, view_batch?.records?.get(reaction), true);
		if (is_derived ? batch_values === null || real && is_outdated(reaction) : real) abort_signal(reaction.ac);
		for (var b = first_batch; b !== null; b = b.next) if (supersedes(batch, b)) abort_record(reaction, b.records?.get(reaction), true);
	}

	function set_global_signal(reaction) {
		abort_signal(reaction.ac);
		reaction.ac = abort_controller;
	}

	function is_outdated({ deps, dv }) {
		return dv === null || dv.some((version, i) =>   deps[i].wv !== version);
	}

	function supersedes(batch, other) {
		return batch !== null && !batch.is_fork && !other.is_fork && other.id < batch.id && (batch_values === null || other.previous.size === 0 || batch.folded.includes(other));
	}

	function abort_all(reaction) {
		if (!abort_signals_used || (reaction.f & 0x8000000) === 0) return false;
		reaction.f ^= HAS_ABORT_CONTROLLER;
		abort_signal(reaction.ac);
		reaction.ac = null;
		for (var b = first_batch; b !== null; b = b.next) {
			var record = b.records?.get(reaction);
			if (record?.ac) {
				abort_signal(record.ac);
				record.ac = null;
			}
		}
		return true;
	}

	function is_recorded_effect(flags) {
		if ((flags & 4194304) === 0 && (flags & 32784) !== 32784) return false;
		return view_batch !== null && view_batch === current_batch;
	}

	function update_reaction(reaction) {
		const batch = current_batch;
		var previous_deps = new_deps;
		var previous_read_start = read_start;
		var previous_view_read_versions = view_read_versions;
		var previous_untracked_writes = untracked_writes;
		var previous_reaction = active_reaction;
		var previous_updating_reaction = updating_reaction;
		var previous_sources = current_sources;
		var previous_component_context = component_context;
		var previous_untracking = untracking;
		var previous_update_version = update_version;
		var flags = reaction.f;
		var deps = reaction.deps;
		read_start = read_end;
		new_deps =   (null);
		view_read_versions = null;
		untracked_writes = null;
		active_reaction = (flags & 96) === 0 ? reaction : null;
		current_sources = null;
		updating_reaction = reaction;
		set_component_context(reaction.ctx);
		untracking = false;
		update_version = ++update_id;
		var previous_abort_controller = abort_controller;
		abort_controller = null;
		if (abort_signals_used && (flags & 0x8000000) !== 0) abort_replaced(reaction, flags);
		try {
			reaction.f |= REACTION_IS_UPDATING;
			var result = (0, reaction.fn)();
			reaction.f |= REACTION_RAN;
			update_dependencies(reaction, flags, result, false);
			if (untracked_writes !== null && is_runes() && !untracking && read_end > read_start && (reaction.f & 6146) === 0) {
				var version = next_mark_version();
				for (var i = 0; i <   untracked_writes.length; i++) schedule_possible_effect_self_invalidation(
					untracked_writes[i],
					reaction,
					version

				);
			}
			if (untracked_writes !== null && previous_reaction !== null && previous_reaction === previous_updating_reaction && previous_reaction !== reaction) {
				if (previous_untracked_writes === null) previous_untracked_writes = untracked_writes;
				else previous_untracked_writes.push(...  (untracked_writes));
			}
			return result;
		} catch (error) {
			var value = error;
			try {
				if (speculating && (flags & 2) !== 0) throw error;
				value = handle_error(error);
			} finally {
				update_dependencies(reaction, flags, value, value === error);
			}
			return value;
		} finally {
			var signal =   abort_controller?.signal;
			if (abort_signals_used && batch !== null && signal !== void 0) signal.addEventListener("abort", () => {
				if (current_batch !== null) {
					const target = merge_target(batch);
					if (target !== current_batch && target.linked && !target.is_fork) (current_batch.merge_requests ??=   new Set()).add(target);
				}
			});
			if (new_deps !== null) restore_reads(new_deps, new_deps.length);
			if (deps !== null) restore_reads(deps, get_skipped_deps());
			reaction.f ^= REACTION_IS_UPDATING;
			read_end = read_start;
			read_start = previous_read_start;
			new_deps = previous_deps;
			view_read_versions = previous_view_read_versions;
			untracked_writes = previous_untracked_writes;
			active_reaction = previous_reaction;
			updating_reaction = previous_updating_reaction;
			current_sources = previous_sources;
			set_component_context(previous_component_context);
			untracking = previous_untracking;
			update_version = previous_update_version;
			abort_controller = previous_abort_controller;
		}
	}

	function restore_reads(deps, length) {
		if (read_start === 1) for (let i = 0; i < length; i++) deps[i].rv = 0;
		else for (let i = length - 1; i >= 0; i--) deps[i].rv =   (read_stack.pop());
	}

	function update_dependencies(reaction, flags, value, error) {
		var deps = reaction.deps;
		var length = read_end - read_start;
		var dv = reaction.dv;
		if ((reaction.f & 16384) !== 0) {
			abort_signal(abort_controller);
			return;
		}
		if (abort_signals_used && abort_controller !== null && (reaction.f & 0x8000000) === 0) {
			abort_signal(abort_controller);
			abort_controller = null;
		}
		if ((flags & 2) !== 0 && is_destroying_effect && !is_eager) {
			store_teardown_run(deps, length, flags, value, error);
			return;
		}
		if ((flags & 2) !== 0 && batch_values === null && first_batch !== null && first_batch.next !== null) keep_global_run(
			reaction,
			flags

		);
		if (new_deps === null && batch_values === null && dv !== null && length === deps?.length && reaction.edges === deps && (flags & 4194320) === 0) {
			for (var i = 0; i < length; i++) dv[i] = deps[i].wv;
			if (dv.length !== length) dv.length = length;
			if ((flags & 2) !== 0) set_derived_value(
				reaction,
				value,
				error

			);
			if (abort_signals_used && (reaction.ac || abort_controller)) set_global_signal(reaction);
			return;
		}
		update_record(reaction, flags, length, value, error);
	}

	function set_derived_value(derived, value, error) {
		if (speculating && error) {
			derived.dv = null;
			set_signal_status(derived, DIRTY);
			return;
		}
		var flags = derived.f & ~ASSIGNED;
		if (error || (flags & 8388608) !== 0 || !derived.equals(value)) {
			derived.v = value;
			derived.wv = increment_write_version(true);
			flags = error ? flags | ERROR_VALUE : flags & ~ERROR_VALUE;
		}
		derived.f = flags;
		update_derived_status(derived);
	}

	function update_record(reaction, flags, length, value, error) {
		var should_record = is_recorded_effect(flags);
		var deps = reaction.deps;
		var read = deps;
		var skipped_deps = get_skipped_deps();
		if (new_deps !== null || skipped_deps !== deps?.length) read = skipped_deps === 0 ? new_deps :   deps.slice(0, skipped_deps).concat(new_deps ?? []);
		var dv = (!should_record && batch_values === null ? reaction.dv : view_read_versions) ?? [];
		if (batch_values === null) for (var i = 0; i < length; i++) dv[i] =   read[i].wv;
		else for (i = 0; i < length; i++) {
			var dep =   read[i];
			if ((dep.f & 2) === 0) dv[i] = (batch_values.get(dep) ?? dep).wv;
			else dv[i] ??= -1;
		}
		if (batch_values !== null && (flags & 2) !== 0) {
			var derived =   (reaction);
			var written = batch_values.get(derived);
			should_record = written !== void 0 && written.wv !== derived.wv;
			for (i = 0; !should_record && i < length; i++) {
				dep =   read[i];
				should_record = dv[i] !== dep.wv || (dep.f & 6144) !== 0;
			}
			if (!should_record) keep_global_run(derived, flags);
		}
		if (dv.length !== length) dv.length = length;
		var keep = should_record || has_batch_record(reaction);
		var tracking = effect_tracking() && (reaction.f & 512) !== 0;
		var edges = reaction.edges;
		if (should_record && edges !== null) {
			if (new_deps !== null) {
				reaction.edges = edges = edges.slice();
				for (dep of new_deps) if (!includes.call(edges, dep)) {
					edges.push(dep);
					if (tracking) (dep.reactions ??= []).push(reaction);
				}
			}
		} else if (!keep && edges === deps) {
			if (edges !== null) for (i = skipped_deps; i < edges.length; i++) remove_reaction(reaction, edges[i]);
			if (tracking && new_deps !== null) for (dep of new_deps) (dep.reactions ??= []).push(reaction);
			reaction.edges = read;
		} else {
			var added = new Set(read);
			if (keep) for (var b = first_batch; b !== null; b = b.next) for (dep of b.records?.get(reaction)?.deps ?? []) added.add(dep);
			var next = keep ? Array.from(added) : read;
			for (dep of edges ?? []) if (!added.delete(dep)) remove_reaction(reaction, dep);
			if (tracking) for (dep of added) (dep.reactions ??= []).push(reaction);
			reaction.edges = next;
		}
		if (should_record) {
			var batch =   (view_batch);
			(batch.records ??=   new Map()).set(reaction, (flags & 2) !== 0 ? {
				deps: read,
				dv,
				v: value,
				e: error,
				wv: derived_version(
					reaction,
					batch,
					value,
					error

				),
				ac: abort_controller
			} : {
				deps: read,
				dv,
				ac: abort_controller
			});
		} else {
			reaction.deps = read;
			reaction.dv = dv;
			if (abort_signals_used && (reaction.ac || abort_controller)) set_global_signal(reaction);
			if ((flags & 2) !== 0) {
				set_derived_value(
					reaction,
					value,
					error

				);
				view_batch?.records?.delete(reaction);
			}
		}
	}

	function keep_global_run(derived, flags) {
		var dv = derived.dv;
		if (dv === null || dv.length === 0 || (flags & 67108864) !== 0) return;

		var record;
		var ac = abort_signals_used ? derived.ac : null;
		var live = ac !== null && current_batch !== null && current_batch.is_fork && !ac.signal.aborted;
		for (var batch = first_batch; batch !== null; batch = batch.next) if (batch !== view_batch && !batch.records?.has(derived)) {
			if (ac === null || live || supersedes(current_batch, batch)) {
				record ??= {
					deps: derived.deps,
					dv: dv.slice(),
					v: derived.v,
					wv: derived.wv,
					e: (flags & ERROR_VALUE) !== 0
				};
				(batch.records ??=   new Map()).set(derived, record);
			}
		}
		if (live && record !== void 0) {
			record.ac = ac;
			derived.ac = null;
		}
	}

	function derived_version(derived, batch, value, error) {
		return derived.wv;
	}

	function promote_record(reaction, record) {
		reaction.deps = record.deps;
		reaction.dv = (reaction.f & 2) !== 0 ? record.dv.slice() : record.dv;
		if ((reaction.f & 2) !== 0) {
			var derived =   (reaction);
			derived.v = record.v;
			derived.wv =   (record.wv);
			derived.f = (record.e ? derived.f | ERROR_VALUE : derived.f & ~ERROR_VALUE) & ~ASSIGNED;
			update_derived_status(derived);
		}
		if (abort_signals_used) abort_signal(reaction.ac);
		reaction.ac = record.ac ?? null;
		record.ac = null;
	}

	function has_batch_record(reaction) {
		for (var batch = first_batch; batch !== null; batch = batch.next) if (batch.records?.has(reaction)) return true;
		return false;
	}

	function prune_edges(effect) {
		var edges = effect.edges;
		var deps = effect.deps;
		if (edges === deps || has_batch_record(effect)) return;
		  for (var dep of edges) if (deps === null || !includes.call(deps, dep)) remove_reaction(effect, dep);
		effect.edges = deps;
	}

	function add_reaction(signal, reaction) {
		var reactions = signal.reactions ??= [];
		if (!includes.call(reactions, reaction)) reactions.push(reaction);
	}

	function remove_reaction(signal, dependency) {
		let reactions = dependency.reactions;
		if (reactions !== null) {
			var index = index_of.call(reactions, signal);
			if (index !== -1) {
				var new_length = reactions.length - 1;
				if (new_length === 0) reactions = dependency.reactions = null;
				else {
					reactions[index] = reactions[new_length];
					reactions.pop();
				}
			}
		}
		if (reactions === null && (dependency.f & 2) !== 0 && (new_deps === null || !includes.call(new_deps, dependency))) {
			var derived =   (dependency);
			if ((derived.f & 512) !== 0) {
				derived.f ^= 512;
				view_cache?.delete(derived);
			}
			if (derived.v !== UNINITIALIZED) update_derived_status(derived);
			if (abort_signals_used && abort_all(derived)) {
				invalidate_derived_checks();
				set_signal_status(derived, DIRTY);
				derived.dv = null;
				for (var b = first_batch; b !== null; b = b.next) b.records?.delete(derived);
				view_cache?.delete(derived);
			}
			freeze_derived_effects(derived);
			remove_reactions(derived);
		}
	}

	function remove_reactions(signal) {
		var dependencies = signal.edges;
		if (dependencies === null) return;
		for (var i = 0; i < dependencies.length; i++) remove_reaction(signal, dependencies[i]);
	}

	function update_effect(effect) {
		var flags = effect.f;
		if ((flags & 16384) !== 0) return;
		set_signal_status(effect, 0);
		var previous_effect = active_effect;
		active_effect = effect;
		if (dev_fallback_default) {
			var previous_component_fn = dev_current_component_function;
			set_dev_current_component_function(effect.component_function);
			var previous_stack =   (dev_stack);
			set_dev_stack(effect.dev_stack ?? dev_stack);
		}
		try {
			if ((flags & 16777232) !== 0) destroy_block_effect_children(effect);
			else destroy_effect_children(effect);
			execute_effect_teardown(effect);
			if ((effect.f & 16384) !== 0) return;
			var teardown = update_reaction(effect);
			effect.teardown = typeof teardown === "function" ? teardown : null;
			if ((flags & 96) === 0) effect.wv = write_version;
		} finally {
			active_effect = previous_effect;
			if (dev_fallback_default) {
				set_dev_current_component_function(previous_component_fn);
				set_dev_stack(previous_stack);
			}
		}
	}

	async function tick() {
		await Promise.resolve();
		flushSync();
	}

	function get(signal) {
		var flags = signal.f;
		var is_derived = (flags & 2) !== 0;
		var should_connect = false;
		captured_signals?.add(signal);

		var late_reader = null;
		var tracked = false;
		if (active_reaction !== null && !untracking) {
			if (!(active_effect !== null && (active_effect.f & 16384) !== 0) && (current_sources === null || !current_sources.has(signal))) {
				should_connect = is_derived && (signal.f & 512) === 0 && (active_reaction.f & 512) !== 0;
				var deps = active_reaction.deps;
				if ((active_reaction.f & 2097152) !== 0) {
					if (signal.rv < read_start) {
						if (read_start !== 1) read_stack.push(signal.rv);
						signal.rv = read_end++;
						if (new_deps !== null) new_deps.push(signal);
						else if (deps === null || deps[signal.rv - read_start] !== signal) new_deps = [signal];
					}
					tracked = true;
				} else {
					late_reader = active_reaction;
					var edges = active_reaction.edges;
					if (edges === null || !includes.call(edges, signal)) active_reaction.edges = edges === null ? [signal] : [...edges, signal];
					add_reaction(signal, active_reaction);
				}
			}
		}
		if (dev_fallback_default) {
			if (!untracking && view_batch === null && reactivity_loss_tracker && !reactivity_loss_tracker.warned && (active_reaction === null || (active_reaction.f & 2097152) === 0) && (reactivity_loss_tracker.effect.f & 2097152) === 0 && !reactivity_loss_tracker.effect_deps.has(signal)) {
				reactivity_loss_tracker.warned = true;
				await_reactivity_loss({ name  : signal.label });
				var trace = get_error("traced at");
				if (trace) console.warn(trace);
			}
			recent_async_deriveds.delete(signal);
		}
		if (is_destroying_effect && !is_eager) {
			var held = teardown_view(signal);
			if (held !== void 0) {
				if (held.e) throw held.v;
				return held.v;
			}
		}

		var view;
		if (is_derived) {
			var derived =   (signal);
			var is_new = (flags & 32768) === 0 && derived.edges === null;
			if (should_connect) derived.f |= 512;
			if ((flags & 512) === 0 && !is_new) {
				var outermost = checked_deps === 0;
				if (outermost) {
					checked_deps = 1;
					read_stamp = next_mark_version();
				}
				try {
					if (batch_values === null) update_derived(derived);
					else view = get_view(derived);
				} finally {
					if (outermost) end_derived_checks();
					if (should_connect) {
						unfreeze_derived_effects(derived);
						reconnect(derived);
					}
				}
			} else if (batch_values === null) update_derived(derived);
			else view = get_view(derived);
			if (view !== void 0 && tracked) {
				var index = signal.rv - read_start;
				var versions = view_read_versions ??= new Array(index + 1);
				var seen = versions[index];
				if (seen === void 0) versions[index] = view.wv;
				else if (seen !== view.wv) versions[index] = -1;
			}
		} else if (batch_values !== null) view = batch_values.get(signal);
		if (late_reader !== null) record_late_read(late_reader, signal, view === void 0 ? signal.wv : view.wv);
		if (view !== void 0 && view !== signal) {
			if (view.e) throw view.v;
			return view.v;
		}
		if ((signal.f & 8388608) !== 0) throw signal.v;
		return signal.v;
	}

	function record_late_read(reaction, signal, version) {
		var run = run_of(reaction);
		var deps = run.deps;
		if (run.dv !== null && (deps === null || !includes.call(deps, signal))) {
			run.deps = deps === null ? [signal] : [...deps, signal];
			run.dv.push(version);
		}
	}

	function reconnect(derived) {
		derived.f |= 512;
		if (derived.edges === null) return;
		for (const dep of derived.edges) {
			add_reaction(dep, derived);
			if ((dep.f & 2) !== 0 && (dep.f & 512) === 0) {
				unfreeze_derived_effects(
					dep

				);
				reconnect(
					dep

				);
			}
		}
	}

	function store_teardown_run(deps, length, flags, value, error) {
		var wv = 0;
		var skipped_deps = get_skipped_deps();
		for (var i = 0; i < length; i++) {
			var dep = i < skipped_deps ?   deps[i] :   new_deps[i - skipped_deps];
			wv = Math.max(wv, teardown_version_of(dep));
		}
		teardown_run = {
			v: value,
			wv,
			e: error,
			assigned: (flags & ASSIGNED) !== 0
		};
	}

	function teardown_view(signal) {
		var written = signal.wv > teardown_version ? void 0 : teardown_context?.reverted_values.get(signal);
		if ((signal.f & 2) === 0) return written;
		var derived =   (signal);
		var cache = (teardown_context ?? push_teardown_context()).derived_cache ??=   new Map();
		var record = cache.get(derived);
		if (record !== void 0) return record;
		var held = written ?? batch_values?.get(derived);
		var assigned = held === void 0 ? (derived.f & ASSIGNED) !== 0 : held.assigned;
		var dv = held === void 0 && !assigned ? derived.dv : null;
		var deps = derived.deps ?? [];
		var holds = assigned || dv !== null;
		var length = dv?.length ?? deps.length;
		held ??= {
			v: derived.v,
			wv: derived.wv,
			e: (derived.f & ERROR_VALUE) !== 0,
			assigned: (derived.f & ASSIGNED) !== 0
		};
		for (var i = 0; holds && i < length; i++) {
			var version = teardown_version_of(deps[i]);
			holds = dv === null ? version <= held.wv : version === dv[i];
		}
		if (holds) record = held;
		else {
			execute_derived(derived);
			record = teardown_run;
			if (held.wv < record.wv && !held.e && !record.e && derived.equals.call(held, record.v)) record.wv = held.wv;
		}
		cache.set(derived, record);
		return record;
	}

	function teardown_version_of(signal) {
		return (teardown_view(signal) ?? batch_values?.get(signal) ?? signal).wv;
	}

	function untrack(fn) {
		var previous_untracking = untracking;
		try {
			untracking = true;
			return fn();
		} finally {
			untracking = previous_untracking;
		}
	}

	function is_capture_event(name) {
		return name.endsWith("capture") && name !== "gotpointercapture" && name !== "lostpointercapture";
	}

	var DELEGATED_EVENTS = [
		"beforeinput",
		"click",
		"change",
		"dblclick",
		"contextmenu",
		"focusin",
		"focusout",
		"input",
		"keydown",
		"keyup",
		"mousedown",
		"mousemove",
		"mouseout",
		"mouseover",
		"mouseup",
		"pointerdown",
		"pointermove",
		"pointerout",
		"pointerover",
		"pointerup",
		"touchend",
		"touchmove",
		"touchstart"
	];

	function can_delegate_event(event_name) {
		return DELEGATED_EVENTS.includes(event_name);
	}

	var DOM_BOOLEAN_ATTRIBUTES = [
		"allowfullscreen",
		"async",
		"autofocus",
		"autoplay",
		"checked",
		"controls",
		"default",
		"disabled",
		"formnovalidate",
		"indeterminate",
		"inert",
		"ismap",
		"loop",
		"multiple",
		"muted",
		"nomodule",
		"novalidate",
		"open",
		"playsinline",
		"readonly",
		"required",
		"reversed",
		"seamless",
		"selected",
		"webkitdirectory",
		"defer",
		"disablepictureinpicture",
		"disableremoteplayback"
	];

	var ATTRIBUTE_ALIASES = {
		formnovalidate: "formNoValidate",
		ismap: "isMap",
		nomodule: "noModule",
		playsinline: "playsInline",
		readonly: "readOnly",
		defaultvalue: "defaultValue",
		defaultchecked: "defaultChecked",
		srcobject: "srcObject",
		novalidate: "noValidate",
		allowfullscreen: "allowFullscreen",
		disablepictureinpicture: "disablePictureInPicture",
		disableremoteplayback: "disableRemotePlayback"
	};

	function normalize_attribute(name) {
		name = name.toLowerCase();
		return ATTRIBUTE_ALIASES[name] ?? name;
	}
	[...DOM_BOOLEAN_ATTRIBUTES];

	var PASSIVE_EVENTS = ["touchstart", "touchmove"];

	function is_passive_event(name) {
		return PASSIVE_EVENTS.includes(name);
	}

	var event_symbol = Symbol("events");
	var propagation_stopped_at = Symbol("propagation stopped at");

	var all_registered_events =   new Set();

	var root_event_handles =   new Set();

	function replay_events(dom) {
		if (!hydrating) return;
		remove_attribute(dom, "onload");
		remove_attribute(dom, "onerror");
		const event = dom.__e;
		if (event !== void 0) {
			dom.__e = void 0;
			queueMicrotask(() => {
				if (dom.isConnected) dispatch_event(dom, event);
			});
		}
	}

	function create_event(event_name, dom, handler, options = {}) {
		var is_custom_renderer = current_renderer != null;

		function target_handler(...args) {
			if (is_custom_renderer) return without_reactive_context(() => {
				return handler?.apply(
					this  ,
					args
				);
			});
			var event =   (args[0]);
			if (!options.capture) handle_event_propagation.call(dom, event);
			if (options.capture || event[propagation_stopped_at] !== dom) return without_reactive_context(() => {
				return handler?.call(this, event);
			});
		}
		add_event_listener(dom, event_name, target_handler, options);
		return target_handler;
	}

	function event(event_name, dom, handler, capture, passive) {
		var options = {
			capture,
			passive
		};
		var target_handler = create_event(event_name, dom, handler, options);
		if (current_renderer == null && (dom === document.body || dom === window || dom === document || dom instanceof HTMLMediaElement)) teardown(() => {
			remove_event_listener(dom, event_name, target_handler, options);
		});
	}

	function delegated(event_name, element, handler) {
		(element[event_symbol] ??= {})[event_name] = handler;
	}

	function delegate(events) {
		for (var i = 0; i < events.length; i++) all_registered_events.add(events[i]);
		for (var fn of root_event_handles) fn(events);
	}

	var delegated_listeners =   new Map();

	function listen_to_delegated_events(target) {

		var registered_events =   new Set();

		var event_handle = (events) => {
			for (var i = 0; i < events.length; i++) {
				var event_name = events[i];
				if (registered_events.has(event_name)) continue;
				registered_events.add(event_name);
				var passive = is_passive_event(event_name);
				for (const node of [target, document]) {
					var counts = delegated_listeners.get(node);
					if (counts === void 0) {
						counts =   new Map();
						delegated_listeners.set(node, counts);
					}
					var count = counts.get(event_name);
					if (count === void 0) {
						node.addEventListener(event_name, handle_event_propagation, { passive });
						counts.set(event_name, 1);
					} else counts.set(event_name, count + 1);
				}
			}
		};
		event_handle(array_from(all_registered_events));
		root_event_handles.add(event_handle);
		return () => {
			for (var event_name of registered_events) for (const node of [target, document]) {
				var counts =   (delegated_listeners.get(node));
				var count =   (counts.get(event_name));
				if (--count == 0) {
					node.removeEventListener(event_name, handle_event_propagation);
					counts.delete(event_name);
					if (counts.size === 0) delegated_listeners.delete(node);
				} else counts.set(event_name, count);
			}
			root_event_handles.delete(event_handle);
		};
	}
	var last_propagated_event = null;
	var last_propagated_event_clear_scheduled = false;

	function handle_event_propagation(event) {
		var handler_element = this;
		var was_stopped = event.cancelBubble;
		if (was_stopped && event[propagation_stopped_at] === handler_element) return;
		if (!was_stopped) delete event[propagation_stopped_at];
		var owner_document =   handler_element.ownerDocument;
		var event_name = event.type;
		var path = event.composedPath?.() || [];
		var current_target =   (path[0] || event.target);
		last_propagated_event = event;
		if (!last_propagated_event_clear_scheduled) {
			last_propagated_event_clear_scheduled = true;
			setTimeout(() => {
				last_propagated_event_clear_scheduled = false;
				last_propagated_event = null;
			});
		}
		var path_idx = 0;
		var handled_at = last_propagated_event === event && event[event_symbol];
		if (handled_at) {
			var at_idx = path.indexOf(handled_at);
			if (at_idx !== -1 && (handler_element === document || handler_element ===   window)) {
				event[event_symbol] = handler_element;
				return;
			}
			var handler_idx = path.indexOf(handler_element);
			if (handler_idx === -1) return;
			if (at_idx <= handler_idx) path_idx = at_idx;
		}
		current_target =   (path[path_idx] || event.target);
		if (current_target === handler_element) return;
		define_property(event, "currentTarget", {
			configurable: true,
			get() {
				return current_target || owner_document;
			}
		});
		var previous_reaction = active_reaction;
		var previous_effect = active_effect;
		set_active_reaction(null);
		set_active_effect(null);
		try {

			var throw_error;

			var other_errors = [];
			while (current_target !== null) {
				if (current_target === handler_element) break;
				try {
					var delegated = current_target[event_symbol]?.[event_name];
					if (delegated != null && (!  current_target.disabled || event.target === current_target)) delegated.call(current_target, event);
				} catch (error) {
					if (throw_error) other_errors.push(error);
					else throw_error = error;
				}
				if (event.cancelBubble) {
					if (!was_stopped) event[propagation_stopped_at] = handler_element;
					break;
				}
				path_idx++;
				current_target = path_idx < path.length ? path[path_idx]   : null;
			}
			if (throw_error) {
				for (let error of other_errors) queueMicrotask(() => {
					throw error;
				});
				throw throw_error;
			}
		} finally {
			current_target = null;
			event[event_symbol] = handler_element;
			delete event.currentTarget;
			set_active_reaction(previous_reaction);
			set_active_effect(previous_effect);
		}
	}
	globalThis?.window?.trustedTypes;

	var TEMPLATE_TAG = IS_XHTML ? "template" : "TEMPLATE";

	function assign_nodes(start, end) {
		var effect =   (active_effect);
		if (effect.nodes === null) effect.nodes = {
			start,
			end,
			a: null,
			t: null
		};
	}

	function fragment_from_tree(structure, ns) {
		var fragment = create_fragment();
		for (var item of structure) {
			if (typeof item === "string") {
				append_child(fragment, create_text(item));
				continue;
			}
			if (item === void 0 || item[0][0] === "/") {
				append_child(fragment, create_comment(item ? item[0].slice(3) : ""));
				continue;
			}
			const [name, attributes, ...children] = item;
			const namespace = name === "svg" ? NAMESPACE_SVG : name === "math" ? NAMESPACE_MATHML : ns;
			var element = create_element(name, namespace, attributes?.is);
			for (var key in attributes) set_attribute$1(element, key, attributes[key]);
			if (children.length > 0) append_child(node_name(element) === TEMPLATE_TAG ?
			  element.content : element, fragment_from_tree(children, node_name(element) === "foreignObject" ? void 0 : namespace));
			append_child(fragment, element);
		}
		return fragment;
	}

	function from_tree(structure, flags) {
		var is_fragment = (flags & 1) !== 0;
		const ns = (flags & 4) !== 0 ? NAMESPACE_SVG : (flags & 8) !== 0 ? NAMESPACE_MATHML : void 0;

		var node;
		function create() {
			var fragment = fragment_from_tree(structure, ns);
			return is_fragment ? fragment   :   get_first_child(fragment);
		}
		return () => {
			if (hydrating) {
				assign_nodes(hydrate_node, null);
				return hydrate_node;
			}

			var clone;
			if (current_renderer !== null) clone =   (create());
			else {
				node ??= create();
				clone =   (import_node(node, true));
			}
			if (is_fragment) assign_nodes(  get_first_child(clone), get_last_child(clone));
			else assign_nodes(clone, clone);
			return clone;
		};
	}

	function text(value = "") {
		if (!hydrating) {
			var t = create_text(value + "");
			assign_nodes(t, t);
			return t;
		}
		var node = hydrate_node;
		if (node_type(node) !== 3) {
			insert_before(node, node = create_hydration_text());
			set_hydrate_node(node);
		} else merge_text_nodes(
			node

		);
		assign_nodes(node, node);
		return node;
	}

	function comment() {
		if (hydrating) {
			assign_nodes(hydrate_node, null);
			return hydrate_node;
		}
		var frag = create_fragment();
		var start = create_comment("");
		var anchor = create_anchor();
		append_child(frag, start);
		append_child(frag, anchor);
		assign_nodes(start, anchor);
		return frag;
	}

	function append(anchor, dom) {
		if (hydrating) {
			var effect =   (active_effect);
			if ((effect.f & 32768) === 0 || effect.nodes.end === null) effect.nodes.end = hydrate_node;
			hydrate_next();
			return;
		}
		if (anchor === null) return;
		insert_before(
			anchor  ,
			dom
		);
	}

	var flags = EFFECT_TRANSPARENT | EFFECT_PRESERVED;

	var boundaries_used = false;

	function boundary(node, props, children, transform_error) {
		boundaries_used = true;
		new Boundary(node, props, children, transform_error);
	}
	var Boundary = class {

		parent;
		is_pending = false;

		transform_error;

		#anchor;

		#hydrate_open = hydrating ? hydrate_node : null;

		#props;

		#children;

		#effect;

		#main_effect = null;

		#pending_effect = null;

		#failed_effect = null;

		#offscreen_fragment = null;

		local_pending_count = 0;
		#pending_count_update_queued = false;

		#effects = [];

		effect_pending = null;

		effect_pending_subscriber = null;

		constructor(node, props, children, transform_error) {
			this.#anchor = node;
			this.#props = props;
			this.#children = (anchor) => {
				var effect =   (active_effect);
				effect.b = this;
				effect.f |= 128;
				children(anchor);
			};
			this.parent =   active_effect.b;
			this.transform_error = transform_error ?? this.parent?.transform_error ?? ((e) => e);
			this.#effect = block(() => {
				if (hydrating) {
					const comment_data = read_hydration_instruction(
						this.#hydrate_open

					);
					hydrate_next();
					if (comment_data.startsWith("[?")) {
						const serialized_error = JSON.parse(comment_data.slice(2));
						this.#hydrate_failed_content(serialized_error);
					} else this.#hydrate_resolved_content();
				} else this.#render();
			}, flags);
			if (hydrating) this.#anchor = hydrate_node;
		}
		#hydrate_resolved_content() {
			var was_hydrating = hydrating;
			try {
				this.#main_effect = branch(() => this.#children(this.#anchor));
			} catch (error) {
				if (was_hydrating) set_hydrating(true);
				this.error(error);
			}
		}

		#hydrate_failed_content(error) {
			const failed = this.#props.failed;
			const { reset, invoke_onerror } = this.#create_reset(error);
			queue_micro_task(invoke_onerror);
			if (!failed) return;
			this.#failed_effect = branch(() => {
				failed(this.#anchor, () => error, () => reset);
			});
		}

		#create_reset(error) {
			var did_reset = false;
			var calling_on_error = false;
			const reset = () => {
				if (this.#is_destroyed()) return;
				if (did_reset) {
					svelte_boundary_reset_noop();
					return;
				}
				did_reset = true;
				if (calling_on_error) svelte_boundary_reset_onerror();
				if (this.#failed_effect !== null) pause_effect(this.#failed_effect, () => {
					this.#failed_effect = null;
				});
				this.#run(() => {
					this.#render();
				});
			};
			const invoke_onerror = () => {
				if (this.#is_destroyed()) return;
				try {
					calling_on_error = true;
					this.#props.onerror?.(error, reset);
					calling_on_error = false;
				} catch (err) {
					invoke_error_boundary(err, this.#effect && this.#effect.parent);
				}
			};
			return {
				reset,
				invoke_onerror
			};
		}
		#is_destroyed() {
			return (this.#effect.f & (DESTROYED | DESTROYING)) !== 0;
		}
		#hydrate_pending_content() {
			this.#props.pending;
		}
		#render() {
			try {
				this.local_pending_count = 0;
				this.#main_effect = branch(() => {
					this.#children(this.#anchor);
				});
				Batch.ensure();
			} catch (error) {
				this.error(error);
			}
		}

		defer_effect(effect) {
			this.#effects.push(effect);
		}

		#run(fn) {
			var previous_effect = active_effect;
			var previous_reaction = active_reaction;
			var previous_ctx = component_context;
			set_active_effect(this.#effect);
			set_active_reaction(this.#effect);
			set_component_context(this.#effect.ctx);
			try {
				return Batch.ensure().with_view(fn);
			} finally {
				set_active_effect(previous_effect);
				set_active_reaction(previous_reaction);
				set_component_context(previous_ctx);
			}
		}

		is_ready(batch) {
			return batch.is_boundary_ready(
				this.#main_effect

			);
		}
		reveal() {
			this.is_pending = false;
			if (this.#pending_effect) pause_effect(this.#pending_effect, () => {
				this.#pending_effect = null;
			});
			if (this.#offscreen_fragment) {
				insert_before(this.#anchor, this.#offscreen_fragment);
				this.#offscreen_fragment = null;
			}
		}

		queue_effects(queue) {
			for (const effect of this.#effects) {
				set_signal_status(effect, DIRTY);
				queue.push(effect);
			}
			this.#effects.length = 0;
		}

		update_effect_pending(d) {}

		error(error) {
			if (error === HYDRATION_ERROR) throw error;
			if (!boundaries_used || !this.#props.onerror && !this.#props.failed) throw error;
			this.#handle_error(error);
		}

		#handle_error(error) {
			if (!boundaries_used) return;
			if (this.#main_effect) {
				destroy_effect(this.#main_effect);
				this.#main_effect = null;
			}
			if (this.#pending_effect) {
				destroy_effect(this.#pending_effect);
				this.#pending_effect = null;
			}
			if (this.#failed_effect) {
				destroy_effect(this.#failed_effect);
				this.#failed_effect = null;
			}
			if (hydrating) {
				set_hydrate_node(
					this.#hydrate_open

				);
				next$12();
				set_hydrate_node(skip_nodes());
			}
			let failed = this.#props.failed;

			const handle_error_result = (transformed_error) => {
				if (this.#is_destroyed()) return;
				const { reset, invoke_onerror } = this.#create_reset(transformed_error);
				invoke_onerror();
				if (failed && !this.#is_destroyed()) this.#failed_effect = this.#run(() => {
					try {
						return branch(() => {
							var effect =   (active_effect);
							effect.b = this;
							effect.f |= 128;
							failed(this.#anchor, () => transformed_error, () => reset);
						});
					} catch (error) {
						invoke_error_boundary(
							error  ,
							this.#effect.parent
						);
						return null;
					}
				});
			};
			queue_micro_task(() => {
				if (this.#is_destroyed()) return;

				var result;
				try {
					result = this.transform_error(error);
				} catch (e) {
					invoke_error_boundary(e, this.#effect && this.#effect.parent);
					return;
				}
				if (result !== null && typeof result === "object" && typeof   result.then === "function")
   result.then(
					handle_error_result,

					(e) => invoke_error_boundary(e, this.#effect && this.#effect.parent)
				);
				else handle_error_result(result);
			});
		}
	};

	function set_text(text, value) {
		var str = value == null ? "" : typeof value === "object" ? `${value}` : value;
		if (str !==   (text[TEXT_CACHE] ??= get_node_value(text))) {
			  text[TEXT_CACHE] = str;
			set_node_value(text, `${str}`);
		}
	}

	function mount(component, options) {
		return _mount(component, options);
	}

	function _mount(Component, options) {
		var was_hydrating_data = hydrating_data;
		set_hydrating_data(false);
		try {
			return _mount_inner(Component, options);
		} finally {
			set_hydrating_data(was_hydrating_data);
		}
	}

	function _mount_inner(Component, { target, anchor, props = {}, events, context, intro = true, transformError, renderer }) {

		var component = void 0;
		var unmount = component_root(() => {
			var anchor_node = anchor ??   append_child(
				target,
				create_anchor()

			);
			new Boundary(
				anchor_node,
				{ pending: () => {} },
				(anchor_node) => {
					push({});
					var ctx =   (component_context);
					if (context) ctx.c = context;
					if (events)
   props.$$events = events;
					if (hydrating) assign_nodes(
						anchor_node,
						null

					);
					component = Component(anchor_node, props) || mark_as_component();
					if (hydrating) {
						  active_effect.nodes.end = hydrate_node;
						if (hydrate_node === null || node_type(hydrate_node) !== 8 || get_node_value(hydrate_node) !== "]") {
							hydration_mismatch();
							throw HYDRATION_ERROR;
						}
					}
					pop();
				},
				transformError

			);
			var stop_listening = renderer ? null : listen_to_delegated_events(
				target

			);
			return () => {
				stop_listening?.();
				if (anchor_node !== anchor) {
					var parent = get_parent_node(
						anchor_node

					);
					if (parent) remove_child(
						parent  ,
						anchor_node
					);
				}
			};
		});
		mounted_components.set(component, unmount);
		return component;
	}

	var mounted_components =   new WeakMap();

	function validate_snippet(snippet, optional = false) {
		if (snippet == null) {
			if (!optional) invalid_snippet_nullish();
		} else if (typeof snippet !== "function" || snippet === Function.prototype.call || snippet === Function.prototype.apply || snippet === Function.prototype.bind) invalid_snippet();
		return snippet;
	}

	var BranchManager = class {

		anchor;

		#batches =   new Map();

		#onscreen =   new Map();

		#offscreen =   new Map();

		#outroing =   new Set();

		#transition = true;

		#renderer = null;

		#oncommit = null;

		constructor(anchor, transition = true) {
			this.anchor = anchor;
			this.#transition = transition;
			this.#renderer = current_renderer;
		}

		#commit(block, batch) {
			if (!this.#batches.has(batch)) return;
			if (block && batch.is_skipped(block)) {
				set_signal_status(block, DIRTY);
				this.#discard(batch);
				return;
			}
			var key =   (this.#batches.get(batch));
			var onscreen = this.#onscreen.get(key);
			if (onscreen) {
				resume_effect(onscreen);
				this.#outroing.delete(key);
			} else {
				var offscreen = this.#offscreen.get(key);
				if (offscreen) {
					this.#onscreen.set(key, offscreen.effect);
					this.#offscreen.delete(key);
					if (dev_fallback_default)
   get_last_child(offscreen.fragment)[HMR_ANCHOR] = this.anchor;
					remove_node(
						get_last_child(offscreen.fragment)

					);
					insert_before(this.anchor, offscreen.fragment);
					onscreen = offscreen.effect;
					onscreen.f &= ~EFFECT_OFFSCREEN;
					resume_effect(onscreen);
				}
			}
			this.#discard(batch);
			for (const [k, effect] of this.#onscreen) {
				if (k === key || this.#outroing.has(k)) continue;
				const on_destroy = () => {
					if (Array.from(this.#batches.values()).includes(k)) {
						var fragment = create_fragment();
						move_effect(effect, fragment);
						effect.f |= EFFECT_OFFSCREEN;
						resume_effect(effect);
						append_child(fragment, create_anchor());
						this.#offscreen.set(k, {
							effect,
							fragment
						});
					} else destroy_effect(effect);
					this.#outroing.delete(k);
					this.#onscreen.delete(k);
				};
				if (this.#transition || !onscreen) {
					this.#outroing.add(k);
					pause_effect(effect, on_destroy, false);
				} else on_destroy();
			}
		}

		#discard = (batch) => {
			for (const b of this.#batches.keys()) if (b === batch || !b.linked) this.#batches.delete(b);
			const keys = Array.from(this.#batches.values());
			for (const [k, branch] of this.#offscreen) if (!keys.includes(k)) {
				destroy_effect(branch.effect);
				this.#offscreen.delete(k);
			}
		};

		ensure(key, fn) {
			var batch =   (current_batch);
			var defer = should_defer_append();
			if (fn && !this.#onscreen.has(key) && !this.#offscreen.has(key)) {
				if (defer) {
					var fragment = create_fragment();
					var target = create_anchor();
					append_child(fragment, target);
					var effect = branch(() => fn(target));
					effect.f |= EFFECT_OFFSCREEN;
					batch.unskip_new_effect(effect);
					this.#offscreen.set(key, {
						effect,
						fragment
					});
				} else this.#onscreen.set(key, branch(() => fn(this.anchor)));
			}
			this.#batches.set(batch, key);
			if (hydrating) this.anchor = hydrate_node;
			if (defer || false) {
				for (const [k, effect] of this.#onscreen) if (k === key) batch.unskip_effect(effect);
				else batch.skip_effect(effect);
				for (const [k, branch] of this.#offscreen) if (k === key) batch.unskip_effect(branch.effect);
				else batch.skip_effect(branch.effect);
				this.#oncommit ??= this.#commit.bind(this, active_effect);
				batch.oncommit(this.#oncommit);
				batch.ondiscard(this.#discard);
			} else {
				this.#commit(null, batch);
				if (batch !== null && batch.has_skipped_branches) {
					var selected = this.#onscreen.get(key);
					if (selected !== void 0) batch.unskip_effect(selected);
				}
			}
		}
	};

	function snippet(node, get_snippet, ...args) {
		var branches = new BranchManager(node);
		block(() => {
			const snippet = get_snippet() ?? null;
			if (dev_fallback_default) validate_snippet(snippet);
			branches.ensure(snippet, snippet && ((anchor) => snippet(anchor, ...args)));
		}, EFFECT_TRANSPARENT);
	}

	if (dev_fallback_default) {

		function throw_rune_error(rune) {
			if (!(rune in globalThis)) {

				let value;
				Object.defineProperty(globalThis, rune, {
					configurable: true,
					get: () => {
						if (value !== void 0) return value;
						rune_outside_svelte({ rune });
					},
					set: (v) => {
						value = v;
					}
				});
			}
		}
		throw_rune_error("$state");
		throw_rune_error("$effect");
		throw_rune_error("$derived");
		throw_rune_error("$inspect");
		throw_rune_error("$props");
		throw_rune_error("$bindable");
	}

	function if_block(node, fn, elseif = false) {

		var marker;
		if (hydrating) {
			marker = hydrate_node;
			hydrate_next();
		}
		var branches = new BranchManager(node);

		function update_branch(key, fn) {
			if (hydrating) {
				var data = read_hydration_instruction(
					marker

				);
				if (key !== parseInt(data.substring(1))) {
					var anchor = skip_nodes();
					set_hydrate_node(anchor);
					branches.anchor = anchor;
					set_hydrating(false);
					branches.ensure(key, fn);
					set_hydrating(true);
					return;
				}
			}
			branches.ensure(key, fn);
		}
		block(() => {
			var has_branch = false;
			fn((fn, key = 0) => {
				has_branch = true;
				update_branch(key, fn);
			});
			if (!has_branch) update_branch(-1, null);
		}, elseif ? EFFECT_TRANSPARENT : 0);
	}

	var NAN = Symbol("NaN");

	function key(node, get_key, render_fn) {
		if (hydrating) hydrate_next();
		var branches = new BranchManager(node);
		var legacy = !is_runes();
		block(() => {
			var key = get_key();
			if (key !== key) key =   (NAN);
			if (legacy && key !== null && typeof key === "object") key =   ({});
			branches.ensure(key, render_fn);
		});
	}

	function clsx(value) {
		return typeof value === "object" ? merge_classes(value) : value ?? "";
	}
	var whitespace = /[ \t\n\r\f\v\u00a0\ufeff]+/;

	function merge_classes(value) {

		var parts = [];

		var classes =   new Map();

		function append(part) {
			var index = parts.length;
			parts.push(part);
			if (!whitespace.test(part)) {
				var occurrences = classes.get(part);
				if (occurrences) occurrences.push(index);
				else classes.set(part, [index]);
			}
		}
		function pop() {
			parts.pop();
			while (parts[parts.length - 1] === "") parts.pop();
		}

		function visit(value) {
			if (!value) return;
			if (typeof value === "string" || typeof value === "number") {
				if (parts.length) append(" ");
				for (var part of ("" + value).match(/[^ \t\n\r\f\v\u00a0\ufeff]+|[ \t\n\r\f\v\u00a0\ufeff]/g) || []) append(part);
			} else if (is_array(value)) for (var i = 0; i < value.length; i++) visit(value[i]);
			else if (typeof value === "object") for (var key in value) {
				var enabled = value[key];
				if (enabled && key) visit(key);
				else if (enabled === false) for (var name of key.split(whitespace)) {
					var occurrences = classes.get(name);
					if (!occurrences) continue;
					classes.delete(name);
					for (var index of occurrences) if (index < parts.length - 2) parts[index] = parts[index + 1] = "";
					else {
						pop();
						pop();
					}
				}
			}
		}
		visit(value);
		return parts.join("");
	}

	function remove_class(classname, key) {
		var a = 0;
		while ((a = classname.indexOf(key, a)) >= 0) {
			var b = a + key.length;
			if ((a === 0 || whitespace.test(classname[a - 1])) && (b === classname.length || whitespace.test(classname[b]))) {
				if (b === classname.length) return classname.substring(0, a - 1);
				classname = classname.substring(0, a) + classname.substring(b + 1);
			} else a = b;
		}
		return classname;
	}

	function to_class(value, hash, directives) {
		var classname = value == null ? "" : "" + value;
		if (hash) classname = classname ? classname + " " + hash : hash;
		if (directives) {
			for (var key of Object.keys(directives)) if (directives[key]) classname = classname ? classname + " " + key : key;
			else if (classname.length) classname = remove_class(classname, key);
		}
		return classname === "" ? null : classname;
	}

	function append_styles(styles, important = false) {
		var separator = important ? " !important;" : ";";
		var css = "";
		for (var key of Object.keys(styles)) {
			var value = styles[key];
			if (value != null && value !== "") css += " " + key + ": " + value + separator;
		}
		return css;
	}

	function to_css_name(name) {
		if (name[0] !== "-" || name[1] !== "-") return name.toLowerCase();
		return name;
	}

	function to_style(value, styles) {
		if (styles) {
			var new_style = "";

			var normal_styles;

			var important_styles;
			if (Array.isArray(styles)) {
				normal_styles = styles[0];
				important_styles = styles[1];
			} else normal_styles = styles;
			if (value) {
				value = String(value).trim();

				var in_str = false;
				var in_apo = 0;
				var reserved_names = [];
				if (normal_styles) reserved_names.push(...Object.keys(normal_styles).map(to_css_name));
				if (important_styles) reserved_names.push(...Object.keys(important_styles).map(to_css_name));
				var start_index = 0;
				var property = "";
				var name = null;
				const len = value.length;
				for (var i = 0; i <= len; i++) {
					var c = value[i];
					if (in_str) {
						if (in_str === c) in_str = false;
					} else if (c === "/" && value[i + 1] === "*") {
						var end = value.indexOf("*/", i + 2);
						if (end === -1) break;
						property += value.slice(start_index, i);
						i = end + 1;
						start_index = i + 1;
					} else if (c === "\"" || c === "'") in_str = c;
					else if (c === "(") in_apo++;
					else if (c === ")") in_apo--;
					else if (in_apo === 0) {
						if (c === ":" && name === null) name = to_css_name((property + value.slice(start_index, i)).trim());
						else if (c === ";" || i === len) {
							if (name !== null && !reserved_names.includes(name)) {
								property += value.slice(start_index, i);
								new_style += " " + property.trim() + ";";
							}
							start_index = i + 1;
							property = "";
							name = null;
						}
					}
				}
			}
			if (normal_styles) new_style += append_styles(normal_styles);
			if (important_styles) new_style += append_styles(important_styles, true);
			new_style = new_style.trim();
			return new_style === "" ? null : new_style;
		}
		return value == null ? null : String(value);
	}

	function index(_, i) {
		return i;
	}

	function pause_effects(state, to_destroy, controlled_anchor) {

		var done = [];
		var length = to_destroy.length;

		var group;
		for (var i = 0; i < length; i++) {
			let effect = to_destroy[i];
			pause_effect(effect, () => {
				if (group) {
					group.pending.delete(effect);
					group.done.add(effect);
					if (group.pending.size === 0) {
						var groups =   (state.outrogroups);
						destroy_effects(state, array_from(group.done));
						groups.delete(group);
						if (groups.size === 0) state.outrogroups = null;
					}
				} else done.push(effect);
			}, false);
		}
		if (done.length === length) {
			var fast_path = controlled_anchor !== null && state.pending.size === 0;
			if (fast_path) {
				var anchor =   (controlled_anchor);
				var parent_node =   (get_parent_node(anchor));
				clear_text_content(parent_node);
				append_child(parent_node, anchor);
				state.items.clear();
			}
			destroy_effects(state, to_destroy, !fast_path);
		} else {
			group = {
				pending: new Set(to_destroy),
				done: new Set(done)
			};
			for (const effect of done) group.pending.delete(effect);
			(state.outrogroups ??=   new Set()).add(group);
		}
	}

	function selected_effects(state) {
		var selected =   new Set();
		for (const keys of state.pending.values()) for (const key of keys) selected.add(

			state.items.get(key).e
		);
		return selected;
	}

	function destroy_effects(state, to_destroy, remove_dom = true) {
		var preserved_effects = state.pending.size > 0 ? selected_effects(state) : void 0;
		for (var i = 0; i < to_destroy.length; i++) {
			var e = to_destroy[i];
			if (preserved_effects?.has(e)) {
				e.f |= EFFECT_OFFSCREEN;
				move_effect(e, create_fragment());
				resume_effect(e);
				if (e !== state.effect.last) {
					link(state, e.prev, e.next);
					link(state, state.effect.last, e);
					link(state, e, null);
				}
			} else destroy_effect(to_destroy[i], remove_dom);
		}
	}

	function is_outroing(state, effect) {
		if (state.outrogroups !== null) {
			for (const group of state.outrogroups) if (group.pending.has(effect) || group.done.has(effect)) return true;
		}
		return false;
	}

	var offscreen_anchors =   new WeakMap();
	var dom_weak_key = {};

	function get_offscreen_anchor() {
		var cached = offscreen_anchors.get(current_renderer ?? dom_weak_key);
		if (cached) return cached;
		var offscreen_anchor = create_anchor();
		if (current_renderer) append_child(create_fragment(), offscreen_anchor);
		offscreen_anchors.set(current_renderer ?? dom_weak_key, offscreen_anchor);
		return offscreen_anchor;
	}

	function each(node, flags, get_collection, get_key, render_fn, fallback_fn = null) {
		var anchor = node;

		var items =   new Map();
		if ((flags & 4) !== 0) {
			var parent_node =   (node);
			anchor = hydrating ? set_hydrate_node(  get_first_child(parent_node))   : append_child(parent_node, create_anchor());
		}
		if (hydrating) hydrate_next();

		var fallback = null;
		var each_array =   derived_safe_equal(() => {
			var collection = get_collection();
			return is_array(collection) ? collection : collection == null ? [] : array_from(collection)  ;
		});
		if (dev_fallback_default) tag(each_array, "{#each ...}");

		var pending =   new Map();
		var runs = 0;

		function commit(batch) {
			if ((state.effect.f & 16384) !== 0) return;
			state.pending.delete(batch);
			if (runs === 1) return;
			var array = get(each_array);
			state.fallback = fallback;
			reconcile(state, array, anchor, flags, get_key);
			if (fallback !== null) {
				if (array.length === 0) {
					if ((fallback.f & 268435456) === 0) resume_effect(fallback);
					else {
						fallback.f ^= EFFECT_OFFSCREEN;
						move(fallback, null, anchor);
					}
				} else pause_effect(fallback, () => {
					fallback = null;
				});
			}
			destroy_unselected();
		}

		function discard(batch) {
			state.pending.delete(batch);
			if ((state.effect.f & 16384) === 0) destroy_unselected();
		}

		function destroy_unselected() {

			var selected;
			var effect = state.effect.last;
			while (effect !== null) {
				var prev = effect.prev;
				if ((effect.f & 32) !== 0 && effect !== fallback) {
					if ((effect.f & 268435456) === 0) break;
					selected ??= selected_effects(state);
					if (!selected.has(effect) && !is_outroing(state, effect)) destroy_effect(effect);
				}
				effect = prev;
			}
		}

		var state = {
			effect: block(() => {
				var first_run = ++runs === 1;
				var array =   (get(each_array));
				var length = array.length;

				let mismatch = false;
				if (hydrating) {
					if (read_hydration_instruction(anchor) === "[!" !== (length === 0)) {
						anchor = skip_nodes();
						set_hydrate_node(anchor);
						set_hydrating(false);
						mismatch = true;
					}
				}
				var keys =   new Set();
				var batch =   (current_batch);
				var defer = should_defer_append() || false;
				for (var index = 0; index < length; index += 1) {
					if (hydrating && node_type(hydrate_node) === 8 && get_node_value(hydrate_node) === "]") {
						anchor =   (hydrate_node);
						mismatch = true;
						set_hydrating(false);
					}
					var value = array[index];
					var key = get_key(value, index);
					if (dev_fallback_default) {
						var key_again = get_key(value, index);
						if (key !== key_again) each_key_volatile({
							index: String(index),
							a: String(key),
							b: String(key_again)
						});
					}
					var item = first_run ? null : items.get(key);
					if (item) {
						if (item.v) internal_set(item.v, value);
						if (item.i) internal_set(item.i, index);
						if (defer) batch.unskip_effect(item.e);
					} else {
						item = create_item(items, first_run ? anchor : get_offscreen_anchor(), value, key, index, render_fn, flags, get_collection);
						if (!first_run) item.e.f |= EFFECT_OFFSCREEN;
						if (defer) batch.unskip_new_effect(item.e);
						items.set(key, item);
					}
					keys.add(key);
				}
				if (length === 0 && fallback_fn && !fallback) {
					if (first_run) fallback = branch(() => fallback_fn(anchor));
					else {
						fallback = branch(() => fallback_fn(get_offscreen_anchor()));
						fallback.f |= EFFECT_OFFSCREEN;
						if (defer) batch.unskip_new_effect(fallback);
					}
				}
				if (defer && fallback !== null) {
					if (length === 0) batch.unskip_effect(fallback);
					else batch.skip_effect(fallback);
				}
				if (length > keys.size) {
					if (dev_fallback_default) validate_each_keys(array, get_key);
					else each_key_duplicate({
						a: "",
						b: "",
						value: ""
					});
				}
				if (hydrating && length > 0) set_hydrate_node(skip_nodes());
				if (!first_run || defer) {
					pending.set(batch, keys);
					if (defer) {
						if (items.size !== keys.size) {
							for (const [key, item] of items) if (!keys.has(key)) batch.skip_effect(item.e);
						}
						batch.oncommit(commit);
						batch.ondiscard(discard);
					} else {
						commit(batch);
						if (batch !== null && batch.has_skipped_branches) {
							for (const key of keys) {
								var selected = items.get(key);
								if (selected !== void 0) batch.unskip_effect(selected.e);
							}
							if (length === 0 && fallback !== null) batch.unskip_effect(fallback);
						}
					}
				}
				if (mismatch) set_hydrating(true);
				get(each_array);
			}),
			flags,
			items,
			pending,
			outrogroups: null,
			fallback
		};
		if (hydrating) anchor = hydrate_node;
	}

	function skip_to_branch(effect) {
		while (effect !== null && (effect.f & 32) === 0) effect = effect.next;
		return effect;
	}

	function reconcile(state, array, anchor, flags, get_key) {
		var is_animated = (flags & 8) !== 0;
		var length = array.length;
		var items = state.items;
		var current = skip_to_branch(state.effect.first);

		var seen;

		var prev = null;

		var to_animate;

		var matched = [];

		var stashed = [];

		var value;

		var key;

		var effect;

		var i;
		if (is_animated) for (i = 0; i < length; i += 1) {
			value = array[i];
			key = get_key(value, i);
			effect =   items.get(key).e;
			if ((effect.f & 268435456) === 0) {
				effect.nodes?.a?.measure();
				(to_animate ??=   new Set()).add(effect);
			}
		}
		for (i = 0; i < length; i += 1) {
			value = array[i];
			key = get_key(value, i);
			effect =   items.get(key).e;
			if (state.outrogroups !== null) for (const group of state.outrogroups) {
				group.pending.delete(effect);
				group.done.delete(effect);
			}
			if ((effect.f & 8192) !== 0) {
				resume_effect(effect);
				if (is_animated) {
					effect.nodes?.a?.unfix();
					(to_animate ??=   new Set()).delete(effect);
				}
			}
			if ((effect.f & 268435456) !== 0) {
				effect.f ^= EFFECT_OFFSCREEN;
				if (is_animated) effect.nodes?.a?.unfix();
				if (effect === current) {
					move(effect, null, anchor);
					resume_effect(effect);
				} else {
					var next = prev ? prev.next : current;
					if (effect === state.effect.last) state.effect.last = effect.prev;
					if (effect.prev) effect.prev.next = effect.next;
					if (effect.next) effect.next.prev = effect.prev;
					link(state, prev, effect);
					link(state, effect, next);
					move(effect, next, anchor);
					resume_effect(effect);
					prev = effect;
					matched = [];
					stashed = [];
					current = skip_to_branch(prev.next);
					continue;
				}
			}
			if (effect !== current) {
				if (seen !== void 0 && seen.has(effect)) {
					if (matched.length < stashed.length) {
						var start = stashed[0];
						var j;
						prev = start.prev;
						var a = matched[0];
						var b = matched[matched.length - 1];
						for (j = 0; j < matched.length; j += 1) move(matched[j], start, anchor);
						for (j = 0; j < stashed.length; j += 1) seen.delete(stashed[j]);
						link(state, a.prev, b.next);
						link(state, prev, a);
						link(state, b, start);
						current = start;
						prev = b;
						i -= 1;
						matched = [];
						stashed = [];
					} else {
						seen.delete(effect);
						move(effect, current, anchor);
						link(state, effect.prev, effect.next);
						link(state, effect, prev === null ? state.effect.first : prev.next);
						link(state, prev, effect);
						prev = effect;
					}
					continue;
				}
				matched = [];
				stashed = [];
				while (current !== null && current !== effect) {
					(seen ??=   new Set()).add(current);
					stashed.push(current);
					current = skip_to_branch(current.next);
				}
				if (current === null) continue;
			}
			if ((effect.f & 268435456) === 0) matched.push(effect);
			prev = effect;
			current = skip_to_branch(effect.next);
		}
		if (state.outrogroups !== null) {
			for (const group of state.outrogroups) if (group.pending.size === 0) {
				destroy_effects(state, array_from(group.done));
				state.outrogroups?.delete(group);
			}
			if (state.outrogroups.size === 0) state.outrogroups = null;
		}
		if (current !== null || seen !== void 0) {

			var to_destroy = [];
			if (seen !== void 0) {
				for (effect of seen) if ((effect.f & 8192) === 0) to_destroy.push(effect);
			}
			while (current !== null) {
				if ((current.f & 268443648) === 0 && current !== state.fallback) to_destroy.push(current);
				current = skip_to_branch(current.next);
			}
			var destroy_length = to_destroy.length;
			if (destroy_length > 0) {
				var controlled_anchor = (flags & 4) !== 0 && length === 0 ? anchor : null;
				if (is_animated) {
					for (i = 0; i < destroy_length; i += 1) {
						var am = to_destroy[i].nodes?.a;
						am?.measure();
						am?.capture_size();
					}
					for (i = 0; i < destroy_length; i += 1) to_destroy[i].nodes?.a?.set_position();
					for (i = 0; i < destroy_length; i += 1) to_destroy[i].nodes?.a?.set_transform();
				}
				pause_effects(state, to_destroy, controlled_anchor);
			}
		}
		if (is_animated) queue_micro_task(() => {
			if (to_animate === void 0) return;
			for (effect of to_animate) effect.nodes?.a?.apply();
		});
	}

	function create_item(items, anchor, value, key, index, render_fn, flags, get_collection) {
		var v = (flags & 1) !== 0 ? (flags & 16) === 0 ?   mutable_source(value, false, false) : source(value) : null;
		var i = (flags & 2) !== 0 ? source(index) : null;
		if (dev_fallback_default && v) v.trace = () => {
			get_collection()[i?.v ?? index];
		};
		return {
			v,
			i,
			e: branch(() => {
				render_fn(anchor, v ?? value, i ?? index, get_collection);
				return () => {
					items.delete(key);
				};
			})
		};
	}

	function move(effect, next, anchor) {
		if (!effect.nodes) return;
		var node = effect.nodes.start;
		var end = effect.nodes.end;
		var dest = next && (next.f & 268435456) === 0 ?   next.nodes.start : anchor;
		while (node !== null) {
			var next_node =   (  get_next_sibling(node));
			insert_before(dest, node);
			if (node === end) return;
			node = next_node;
		}
	}

	function link(state, prev, next) {
		if (prev === null) state.effect.first = next;
		else prev.next = next;
		if (next === null) state.effect.last = prev;
		else next.prev = prev;
	}

	function validate_each_keys(array, key_fn) {
		const keys =   new Map();
		const length = array.length;
		for (let i = 0; i < length; i++) {
			const key = key_fn(array[i], i);
			if (keys.has(key)) {
				const a = String(keys.get(key));
				const b = String(i);

				let k = String(key);
				if (k.startsWith("[object ")) k = null;
				each_key_duplicate(k === null ? {
					a,
					b
				} : {
					a,
					b,
					value: k
				});
			}
			keys.set(key, i);
		}
	}

	function attach(node, get_fn) {

		var fn = void 0;

		var e;
		managed(() => {
			if (fn !== (fn = get_fn())) {
				if (e) {
					destroy_effect(e);
					e = null;
				}
				if (fn) e = branch(() => {
					effect(() =>   fn(node));
				});
			}
		});
	}

	function set_class(dom, is_html, value, hash, prev_classes, next_classes) {
		var prev =   dom[CLASS_CACHE];
		if (hydrating || prev !== value || prev === void 0 || false) {
			var next_class_name = to_class(value, hash, next_classes);
			if (!hydrating || next_class_name !== get_attribute(dom, "class")) {
				if (next_class_name == null) remove_attribute(dom, "class");
				else if (is_html) dom.className = next_class_name;
				else set_attribute$1(dom, "class", next_class_name);
			}
			  dom[CLASS_CACHE] = value;
		} else if (next_classes && prev_classes !== next_classes) for (var key in next_classes) {
			var is_present = !!next_classes[key];
			if (prev_classes == null || is_present !== !!prev_classes[key]) class_list_toggle(
				dom,
				key,
				is_present

			);
		}
		return next_classes;
	}

	function update_styles(dom, prev = {}, next, priority) {
		for (var key in next) {
			var value = next[key];
			if (prev[key] !== value) {
				if (next[key] == null) style_remove_property(
					dom,
					key

				);
				else style_set_property(
					dom,
					key,
					value,
					priority

				);
			}
		}
	}

	function set_style(dom, value, prev_styles, next_styles) {
		var prev =   dom[STYLE_CACHE];
		if (hydrating || prev !== value || false) {
			var next_style_attr = to_style(value, next_styles);
			if (!hydrating || next_style_attr !== get_attribute(dom, "style")) {
				if (next_style_attr == null) remove_attribute(dom, "style");
				else set_css_text(
					dom,
					next_style_attr

				);
			}
			  dom[STYLE_CACHE] = value;
		} else if (next_styles) {
			if (Array.isArray(next_styles)) {
				update_styles(dom, prev_styles?.[0], next_styles[0]);
				update_styles(dom, prev_styles?.[1], next_styles[1], "important");
			} else update_styles(dom, prev_styles, next_styles);
		}
		return next_styles;
	}

	function set_selected(option, selected) {
		if (current_renderer) {
			set_renderer_property(current_renderer, option, "selected", selected);
			return;
		}
		if (selected) {
			if (!has_attribute(option, "selected")) set_attribute$1(option, "selected", "");
		} else remove_attribute(option, "selected");
	}

	function set_default_select_value(select, value) {
		var mounting = !("__defaultValue" in select);
		if (!mounting && select.__defaultValue === value) return;
		select.__defaultValue = value;
		apply_default_select_value(select, !mounting || "__value" in select);
	}

	function apply_default_select_value(select, preserve) {
		var value = select.__defaultValue;
		var multiple = select.multiple;
		var values = multiple ? value ?? [] : null;
		if (multiple && !is_array(values)) return;
		var index = select.selectedIndex;
		var selected = preserve && multiple ? new Set(select.selectedOptions) : null;
		for (var option of select.options) {
			var option_value = get_option_value(option);
			set_selected(option, multiple ? is_selected(
				values,
				option_value

			) : is(option_value, value));
		}
		if (!preserve) return;
		if (selected !== null) for (option of select.options) {
			var was_selected = selected.has(option);
			if (option.selected !== was_selected) option.selected = was_selected;
		}
		else if (select.selectedIndex !== index) select.selectedIndex = index;
	}

	function select_option(select, value, mounting = false) {
		if (select.multiple) {
			if (value == void 0) return;
			if (!is_array(value)) return select_multiple_invalid_value();
			for (var option of select.options) option.selected = is_selected(value, get_option_value(option));
			return;
		}
		for (option of select.options) if (is(get_option_value(option), value)) {
			if (select.size > 1 && !option.selected) select.selectedIndex = option.index;
			else option.selected = true;
			return;
		}
		if (!mounting || value !== void 0) select.selectedIndex = -1;
	}

	function init_select(select) {
		var observer = new MutationObserver((entries) => {
			if (entries.every(is_selectedcontent_mutation)) return;
			if ("__defaultValue" in select) apply_default_select_value(select, false);
			if ("__value" in select) select_option(select, select.__value);
		});
		observer.observe(select, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: ["value"]
		});
		teardown(() => {
			observer.disconnect();
		});
	}

	function bind_select_value(select, get, set = get) {
		var batches =   new WeakSet();
		var mounting = true;
		listen_to_event_and_reset_event(select, "change", (is_reset) => {
			var query = is_reset ? "[selected]" : ":checked";

			var value;
			if (select.multiple) value = [].map.call(select.querySelectorAll(query), get_option_value);
			else {

				var selected_option = select.querySelector(query) ?? select.querySelector("option:not([disabled])");
				value = selected_option && get_option_value(selected_option);
			}
			set(value);
			select.__value = value;
			if (current_batch !== null) batches.add(current_batch);
		});
		effect(() => {
			var value = get();
			if (select === document.activeElement) {
				if (batches.has(
					view_batch

				)) {
					if (select.multiple && is_array(value)) for (let i = 0; i < value.length; i++) value[i];
					return;
				}
			}
			select_option(select, value, mounting);
			if (mounting && value === void 0) {

				var selected_option = select.querySelector(":checked");
				if (selected_option !== null) {
					value = get_option_value(selected_option);
					set(value);
				}
			}
			select.__value = value;
			mounting = false;
		});
	}

	function get_option_value(option) {
		if ("__value" in option) return option.__value;
		else return option.value;
	}

	function is_selectedcontent_mutation(entry) {
		if (  entry.target.closest("selectedcontent") !== null) return true;
		if (entry.type === "childList") {
			var nodes = [...entry.addedNodes, ...entry.removedNodes];
			return nodes.length > 0 && nodes.every((node) => node.nodeName === "SELECTEDCONTENT");
		}
		return false;
	}

	var CLASS = Symbol("class");
	var STYLE = Symbol("style");
	var IS_CUSTOM_ELEMENT = Symbol("is custom element");
	var IS_HTML = Symbol("is html");
	var LINK_TAG = IS_XHTML ? "link" : "LINK";
	var INPUT_TAG = IS_XHTML ? "input" : "INPUT";
	var OPTION_TAG = IS_XHTML ? "option" : "OPTION";
	var SELECT_TAG = IS_XHTML ? "select" : "SELECT";

	function remove_input_defaults(input) {
		if (!hydrating) return;
		var already_removed = false;
		var remove_defaults = () => {
			if (already_removed) return;
			already_removed = true;
			if (has_attribute(input, "value")) {
				var value = input.value;
				set_attribute(input, "value", null);
				input.value = value;
			}
			if (has_attribute(input, "checked")) {
				var checked = input.checked;
				set_attribute(input, "checked", null);
				input.checked = checked;
			}
		};
		  input[FORM_RESET_HANDLER] = remove_defaults;
		queue_micro_task(remove_defaults);
		add_form_reset_listener();
	}

	function set_value(element, value) {
		var attributes = get_attributes(element);
		if (attributes.value === (attributes.value = value ?? void 0) || current_renderer == null && typeof value === "string" &&
		  element.value === value) return;
		set_element_value(element, value);
	}

	function set_multiple(select, value) {
		var multiple = typeof value === "string" || !!value;
		var attributes = get_attributes(select);
		if (attributes.multiple === multiple) return;
		var initial = !hydrating && attributes.multiple === void 0;
		attributes.multiple = multiple;
		if (select.multiple === multiple) return;
		var options = initial && !multiple ? select.selectedOptions : null;
		var last = options && options.length > 1 ? options[options.length - 1] : null;
		select.multiple = multiple;
		if (last && !last.selected) {
			last.defaultSelected = false;
			last.defaultSelected = true;
		}
	}

	function set_attribute(element, attribute, value, skip_warning) {
		var attributes = get_attributes(element);
		if (hydrating) {
			attributes[attribute] = get_attribute(element, attribute);
			if (attribute === "src" || attribute === "srcset" || attribute === "href" && node_name(element) === LINK_TAG) {
				if (!skip_warning) check_src_in_dev_hydration(element, attribute, value ?? "");
				return;
			}
		}
		var previous = attributes[attribute];
		if (previous === (attributes[attribute] = value)) return;
		if (value == null) remove_attribute(element, attribute);
		else if (typeof value !== "string" && get_setters(element).has(attribute)) element[attribute] = value;
		else if (!(hydrating && (typeof value === "number" || typeof value === "boolean") && previous === String(value))) set_attribute$1(element, attribute, value);
	}

	function set_attributes(element, prev, next, css_hash, should_remove_defaults = false, skip_warning = false) {
		if (hydrating && should_remove_defaults && node_name(element) === INPUT_TAG) {
			if (!("defaultValue" in next || "defaultChecked" in next)) remove_input_defaults(
				element

			);
		}
		var attributes = get_attributes(element);
		var is_custom_element = attributes[IS_CUSTOM_ELEMENT];
		var preserve_attribute_case = !attributes[IS_HTML];
		let is_hydrating_custom_element = hydrating && is_custom_element;
		if (is_hydrating_custom_element) set_hydrating(false);
		var current = prev || {};
		var is_option_element = node_name(element) === OPTION_TAG;
		var is_select_element = node_name(element) === SELECT_TAG;
		try {
			for (var key in prev) if (!(key in next) && key[0] + key[1] !== "$$") next[key] = null;
			if (next.class) next.class = clsx(next.class);
			else if (css_hash || next[CLASS]) next.class = null;
			if (next[STYLE]) next.style ??= null;
			var setters = get_setters(element);
			if (current_renderer == null && node_name(element) === INPUT_TAG && "type" in next && ("value" in next || "__value" in next)) {
				var type = next.type;
				if (type !== current.type || type === void 0 && element.hasAttribute("type")) {
					current.type = type;
					set_attribute(element, "type", type, skip_warning);
				}
			}
			var multiple;
			for (const key in next) {
				let value = next[key];
				if (is_option_element && key === "value" && value == null) {
					element.value = element.__value = "";
					current[key] = value;
					continue;
				}
				if (is_select_element && current_renderer == null && key.toLowerCase() === "multiple") {
					multiple = value;
					continue;
				}
				if (key === "class") {
					set_class(element, current_renderer == null && element.namespaceURI === "http://www.w3.org/1999/xhtml", value, css_hash, prev?.[CLASS], next[CLASS]);
					current[key] = value;
					current[CLASS] = next[CLASS];
					continue;
				}
				if (key === "style") {
					set_style(element, value, prev?.[STYLE], next[STYLE]);
					current[key] = value;
					current[STYLE] = next[STYLE];
					continue;
				}
				var prev_value = current[key];
				if (value === prev_value && !(value === void 0 && has_attribute(element, key))) continue;
				current[key] = value;
				var prefix = key[0] + key[1];
				if (prefix === "$$") continue;
				if (prefix !== "on" && key.length > 2 && prefix.toLowerCase() === "on") continue;
				if (prefix === "on") {

					const opts = {};
					const event_handle_key = "$$" + key;
					let event_name = key.slice(2);
					var is_delegated = current_renderer == null && can_delegate_event(event_name);
					if (is_capture_event(event_name)) {
						event_name = event_name.slice(0, -7);
						opts.capture = true;
					}
					if (!is_delegated && prev_value) {
						if (value != null) continue;
						remove_event_listener(element, event_name, current[event_handle_key], opts);
						current[event_handle_key] = null;
					}
					if (is_delegated) {
						delegated(event_name, element, value);
						delegate([event_name]);
					} else if (value != null) {

						function handle(...args) {
							current[key].apply(this, args);
						}
						current[event_handle_key] = create_event(event_name, element, handle, opts);
					}
				} else if (key === "style") set_attribute(element, key, value);
				else if (key === "autofocus") {
					if (current_renderer == null) autofocus(
						element,
						Boolean(value)

					);
					else if (value) set_attribute$1(element, key, value);
					else remove_attribute(element, key);
				} else if (!is_custom_element && (key === "__value" || key === "value" && value != null)) {
					element.__value = value;
					if (prev_value == null || current_renderer != null || typeof value !== "string" || element.value !== value) set_element_value(element, value);
				} else if (key === "selected" && is_option_element) set_selected(
					element,
					value

				);
				else {
					var name = key;
					if (!preserve_attribute_case) name = normalize_attribute(name);
					var is_default = name === "defaultValue" || name === "defaultChecked";
					if (is_select_element && name === "defaultValue") continue;
					if (value == null && !is_custom_element && !is_default) {
						attributes[key] = null;
						if ((name === "value" || name === "checked") && current_renderer == null) {
							let input =   (element);
							const use_default = prev === void 0;
							if (name === "value") {
								let previous = input.defaultValue;
								remove_attribute(input, name);
								set_element_default_value(input, previous);
								set_element_value(input, input.__value = use_default ? previous : null);
							} else {
								let previous = input.defaultChecked;
								remove_attribute(input, name);
								set_element_default_checked(input, previous);
								set_element_checked(input, use_default ? previous : false);
							}
						} else {
							remove_attribute(element, key);
							if (name === "value") element.__value = null;
						}
					} else if (is_default && current_renderer != null) {
						if (name === "defaultValue") set_element_default_value(element, value);
						else set_element_default_checked(element, value);
						if (name in attributes) attributes[name] = UNINITIALIZED;
					} else if (is_default || (is_custom_element || typeof value !== "string") && setters.has(name)) {
						element[name] = value;
						if (name in attributes) attributes[name] = UNINITIALIZED;
					} else if (current_renderer != null || typeof value !== "function") set_attribute(element, name, value, skip_warning);
				}
			}
			if (is_select_element && current_renderer == null) set_multiple(
				element,
				multiple

			);
		} finally {
			if (is_hydrating_custom_element) set_hydrating(true);
		}
		return current;
	}

	function attribute_effect(element, fn, sync = [], async = [], blockers = [], css_hash, should_remove_defaults = false, skip_warning = false) {
		flatten(blockers, sync, async, (values) => {

			var prev = void 0;

			var effects = {};
			var is_select = node_name(element) === SELECT_TAG;
			var inited = false;
			managed(() => {
				var next = fn(...values.map(get));

				var current = set_attributes(element, prev, next, css_hash, should_remove_defaults, skip_warning);
				if (inited && is_select) {
					var select =   (element);
					if ("defaultValue" in next) set_default_select_value(select, next.defaultValue);
					if ("value" in next) select_option(select, next.value);
				}
				for (let symbol of Object.getOwnPropertySymbols(effects)) if (!next[symbol]) destroy_effect(effects[symbol]);
				for (let symbol of Object.getOwnPropertySymbols(next)) {
					var n = next[symbol];
					if (symbol.description === "@attach" && (!prev || n !== prev[symbol])) {
						if (effects[symbol]) destroy_effect(effects[symbol]);
						effects[symbol] = branch(() => attach(element, () => n));
					}
					current[symbol] = n;
				}
				prev = current;
			});
			if (is_select) {
				var select =   (element);
				effect(() => {
					var attrs =   (prev);
					if ("defaultValue" in attrs) set_default_select_value(select, attrs.defaultValue);
					select_option(select, attrs.value, true);
					init_select(select);
				});
			}
			inited = true;
		});
	}

	function get_attributes(element) {
		return (
		  element[ATTRIBUTES_CACHE] ??= {
			[IS_CUSTOM_ELEMENT]: node_name(element).includes("-"),
			[IS_HTML]: current_renderer == null && element.namespaceURI === "http://www.w3.org/1999/xhtml"
		})  ;
	}

	var setters_cache =   new Map();
	var empty_setters =   new Set();

	function get_setters(element) {
		if (current_renderer) return empty_setters;
		var is = get_attribute(element, "is");
		var cache_key = is || node_name(element);
		var setters = setters_cache.get(cache_key);
		if (setters) return setters;
		setters =   new Set();
		if (!customElements || !(is || cache_key.includes("-")) || customElements.get(is || cache_key.toLowerCase())) setters_cache.set(cache_key, setters);
		var descriptors;
		var proto = element;
		var element_proto = Element.prototype;
		while (element_proto !== proto) {
			descriptors = get_descriptors(proto);
			for (var key in descriptors) if (descriptors[key].set && key !== "innerHTML" && key !== "textContent" && key !== "innerText") setters.add(key);
			proto = get_prototype_of(proto);
		}
		return setters;
	}

	function check_src_in_dev_hydration(element, attribute, value) {
		if (!dev_fallback_default || current_renderer != null) return;
		if (attribute === "srcset" && srcset_url_equal(element, value)) return;
		if (src_url_equal(get_attribute(element, attribute) ?? "", value)) return;
		hydration_attribute_changed({
			attribute,
			html: element.outerHTML.replace(element.innerHTML, element.innerHTML && "..."),
			value: String(value)
		});
	}

	function src_url_equal(element_src, url) {
		if (element_src === url || current_renderer != null) return true;
		return new URL(element_src, document.baseURI).href === new URL(url, document.baseURI).href;
	}

	function split_srcset(srcset) {
		return srcset.split(",").map((src) => src.trim().split(" ").filter(Boolean));
	}

	function srcset_url_equal(element, srcset) {
		if (current_renderer != null) return true;
		var element_urls = split_srcset(element.srcset);
		var urls = split_srcset(srcset);
		return urls.length === element_urls.length && urls.every(([url, width], i) => width === element_urls[i][1] && (src_url_equal(element_urls[i][0], url) || src_url_equal(url, element_urls[i][0])));
	}

	function bind_value(input, get, set = get) {
		var batches =   new WeakSet();
		listen_to_event_and_reset_event(input, "input", async (is_reset) => {
			if (dev_fallback_default && input.type === "checkbox") bind_invalid_checkbox_value();

			var value = is_reset ? input.defaultValue : input.value;
			value = is_numberlike_input(input) ? to_number(value) : value;
			set(value);
			if (current_batch !== null) batches.add(current_batch);
			await tick();
			if (value !== (value = get())) {
				var start = input.selectionStart;
				var end = input.selectionEnd;
				var length = input.value.length;
				input.value = value ?? "";
				if (end !== null) {
					var new_length = input.value.length;
					if (start === end && end === length && new_length > length) {
						input.selectionStart = new_length;
						input.selectionEnd = new_length;
					} else {
						input.selectionStart = start;
						input.selectionEnd = Math.min(end, new_length);
					}
				}
			}
		});
		if (hydrating && input.defaultValue !== input.value || untrack(get) == null && input.value) {
			set(is_numberlike_input(input) ? to_number(input.value) : input.value);
			if (current_batch !== null) batches.add(current_batch);
		}
		render_effect(() => {
			if (dev_fallback_default && input.type === "checkbox") bind_invalid_checkbox_value();
			var value = get();
			if (input === document.activeElement) {
				if (batches.has(
					view_batch

				)) return;
			}
			if (is_numberlike_input(input) && value === to_number(input.value)) return;
			if (input.type === "date" && !value && !input.value) return;
			if (value !== input.value) input.value = value ?? "";
		});
	}

	function is_numberlike_input(input) {
		var type = input.type;
		return type === "number" || type === "range";
	}

	function to_number(value) {
		return value === "" ? null : +value;
	}

	function is_bound_this(bound_value, element_or_component) {
		return bound_value === element_or_component || bound_value?.[STATE_SYMBOL] === element_or_component;
	}

	function bind_this(element_or_component = mark_as_component(), update, get_value, get_parts) {
		var component_effect =   component_context.r;
		var parent =   (active_effect);
		effect(() => {

			var old_parts;

			var parts;
			render_effect(() => {
				old_parts = parts;
				parts = get_parts?.() || [];
				untrack(() => {
					if (!is_bound_this(get_value(...parts), element_or_component)) {
						update(element_or_component, ...parts);
						if (old_parts && is_bound_this(get_value(...old_parts), element_or_component)) update(null, ...old_parts);
					}
				});
			});
			return () => {
				let p = parent;
				while (p !== component_effect && p.parent !== null && p.parent.f & 33554432) p = p.parent;
				const teardown = () => {
					if (parts && is_bound_this(get_value(...parts), element_or_component)) update(null, ...parts);
				};
				const original_teardown = p.teardown;
				p.teardown = () => {
					teardown();
					original_teardown?.();
				};
			};
		});
		return element_or_component;
	}

	var is_store_binding = false;

	function capture_store_binding(fn) {
		var previous_is_store_binding = is_store_binding;
		try {
			is_store_binding = false;
			return [fn(), is_store_binding];
		} finally {
			is_store_binding = previous_is_store_binding;
		}
	}

	function prop(props, key, flags, fallback) {
		var runes = true;
		var bindable = (flags & 8) !== 0;
		var lazy = (flags & 16) !== 0;
		var fallback_value =   (fallback);
		var fallback_dirty = true;
		var fallback_signal =   (void 0);
		var get_fallback = () => {
			if (lazy && runes) {
				fallback_signal ??=   derived(
					fallback

				);
				return get(fallback_signal);
			}
			if (fallback_dirty) {
				fallback_dirty = false;
				fallback_value = lazy ? untrack(
					fallback

				)   : fallback;
			}
			return fallback_value;
		};

		let setter;
		if (bindable) {
			var is_entry_props = STATE_SYMBOL in props || LEGACY_PROPS in props;
			setter = get_descriptor(props, key)?.set ?? (is_entry_props && key in props ? (v) => props[key] = v : void 0);
		}

		var initial_value;
		var is_store_sub = false;
		if (bindable) [initial_value, is_store_sub] = capture_store_binding(() =>   (props[key]));
		else initial_value =   (props[key]);
		if (initial_value === void 0 && fallback !== void 0) {
			initial_value = get_fallback();
			if (setter) {
				props_invalid_value({ key });
				setter(initial_value);
			}
		}

		var getter = () => {
			var value =   (props[key]);
			if (value === void 0) return get_fallback();
			fallback_dirty = true;
			return value;
		};
		if ((flags & 4) === 0) return getter;
		if (setter) {
			var legacy_parent = props.$$legacy;
			return (function(  value,   mutation) {
				if (arguments.length > 0) {
					if (!mutation || legacy_parent || is_store_sub)
   setter(mutation ? getter() : value);
					return value;
				}
				return getter();
			})  ;
		}
		var d = ((flags & 1) !== 0 ? derived : derived_safe_equal)(getter);
		if (dev_fallback_default) d.label = key;
		if (bindable) get(d);
		var parent_effect =   (active_effect);
		return (function(  value,   mutation) {
			if (arguments.length > 0) {
				const new_value = mutation ? get(d) : bindable ? proxy(value) : value;
				set(d, new_value);
				if (fallback_value !== void 0) fallback_value = new_value;
				return value;
			}
			if ((parent_effect.f & 16384) !== 0) return d.v;
			return get(d);
		})  ;
	}

	var KNOWN = new Set("af am ar as az be bg bn bs ca cs da de el en en-GB en-IN es es-419 es-US et eu fa fi fil fr fr-CA gl gu hi hr hu hy id is it iw ja ka kk km kn ko ky lo lt lv mk ml mn mr ms my ne nl no or pa pl pt pt-PT ro ru si sk sl sq sr sr-Latn sv sw ta te th tr uk ur uz vi zh-CN zh-HK zh-TW zu".split(" "));
	var ALIASES = {
		he: "iw",
		nb: "no",
		nn: "no",
		tl: "fil",
		zh: "zh-CN",
		"zh-Hans": "zh-CN",
		"zh-SG": "zh-CN",
		"zh-Hant": "zh-TW",
		"zh-MO": "zh-HK"
	};

	function toYoutubeLanguage(code) {
		for (const candidate of [
			code,
			code.split("-").slice(0, 2).join("-"),
			code.split("-")[0]
		]) {
			const known = ALIASES[candidate] ?? candidate;
			if (KNOWN.has(known)) return known;
		}
	}

	var TABLES = {
		de: {
			archives: "Archiv",
			vosArchives: "Dein Archiv",
			playlists: "Playlists",
			dernieresVideos: "Neueste Videos",
			favoris: "Lieblingskanäle",
			triVisites: "Meistgesehene",
			triAbonnements: "Abos zuerst",
			abonne: "Abonniert",
			favorisVide: "Noch kein Lieblingskanal",
			favorisVideTexte: "Bleib mindestens fünf Minuten auf der Seite eines Kanals, dem du folgst: Er erscheint dann hier, der meistgesehene ganz oben. Deine Abos kommen von selbst dazu, bisher ist aber keines bekannt.",
			favorisSans: "Keine Archive bei deinen Lieblingskanälen",
			favorisSansTexte: "Weder die Kanäle, die du siehst, noch deine abonnierten Kanäle haben Aufzeichnungen auf YouTube.",
			toutesVideos: "Alle Videos",
			directs: "Aufzeichnungen der Livestreams",
			chaineYoutube: "YouTube-Kanal",
			trierPar: "Sortieren nach",
			triDate: "Zuletzt hinzugefügtes Video",
			triNom: "Name des Streamers",
			triNombre: "Anzahl der Videos",
			filtrerPar: "Filtern nach",
			toucheEntree: "Eingabe",
			chercheChaines: "YouTube-Kanäle werden gesucht: {fait} von {n} {n|gefolgten Kanal|gefolgten Kanälen} …",
			compteChaines: "{n} {n|gefolgter Kanal|gefolgte Kanäle}, davon {m} mit Archiv",
			compteBorne: "{n} {n|gefolgter Kanal|gefolgte Kanäle} (die neuesten von {total}), davon {m} mit Archiv",
			vosDernieres: "Deine neuesten Videos",
			dernieresMot: "Neueste Videos: {mot}",
			archivesMot: "Archiv: {mot}",
			champArchives: "Playlist, Streamer oder gesprochenes Wort",
			chercherDit: "„{mot}“ im Gesprochenen suchen",
			lectureListe: "Die vollständige Liste deiner gefolgten Kanäle wird gelesen …",
			listeReprend: "Liste unvollständig, das Lesen wird von selbst fortgesetzt.",
			listeIncomplete: "Liste möglicherweise unvollständig.",
			relireMaintenant: "Jetzt neu lesen",
			relireSuivies: "Meine gefolgten Kanäle neu lesen",
			muettes: "{n} {n|Kanal hat|Kanäle haben} nicht geantwortet: {noms}.",
			videVideos: "Kein Video trägt diesen Namen",
			videListes: "Keine Playlist trägt diesen Namen",
			videTexte: "Repère kann es im Gesprochenen suchen, Video für Video.",
			chercherMot: "Dieses Wort im Gesprochenen suchen",
			illisibles: "Das Archiv kann nicht gelesen werden",
			sansSuivie: "Noch kein gefolgter Kanal bekannt",
			sansSuivieTexte: "Melde dich bei Twitch an und lass die Seitenleiste sich füllen: Das Archiv deiner gefolgten Kanäle erscheint dann hier.",
			aucuneArchive: "Kein Archiv gefunden",
			aucuneTexte: "Keiner deiner gefolgten Kanäle nennt YouTube-Aufzeichnungen auf seiner Twitch-Seite. Du kannst einen in den Optionen von Cowlor’s Sidebar unter „YouTube-Archiv“ hinzufügen.",
			nVideos: "{n} {n|Video|Videos}",
			plusDeVideos: "mehr als {n} {n|Video|Videos}",
			nPlaylists: "{n} {n|Playlist|Playlists}",
			videosVues: "{fait}/{n} {n|Video|Videos} gesehen",
			majLe: "aktualisiert {quand}",
			majTete: "Aktualisiert {quand}",
			derniereTete: "Neuestes Video {quand}",
			chaineInconnue: "Diesen Twitch-Kanal gibt es nicht",
			pageTwitch: "Twitch-Seite von {nom}",
			followers: "{n} Follower",
			regarderLive: "Live ansehen",
			voirChaine: "Kanal ansehen",
			navChaine: "Kanal",
			navAccueil: "Startseite",
			navBio: "Info",
			navClips: "Clips",
			navVideos: "Videos",
			navProgramme: "Zeitplan",
			navChat: "Chat",
			champListe: "Ein Wort, das in der Playlist gesagt wird",
			champChaine: "Ein Wort, das in diesem Archiv gesagt wird",
			playlistNo: "Playlist {i}",
			chaineNo: "Kanal {i}",
			attendue: "„{mot}“ wird gesucht, sobald die Seite bereit ist …",
			sansVod: "Vom Hauptkanal werden nur die Aufzeichnungen gezeigt.",
			chercherVod: "Kanal mit den Aufzeichnungen suchen",
			listePartie: "Diese Playlist gibt es nicht mehr",
			autresPlaylists: "Andere Playlists ansehen",
			toutLire: "Alle abspielen",
			ratees: "{n} {n|Playlist konnte|Playlists konnten} nicht gelesen werden.",
			sansArchive: "Dieser YouTube-Kanal hat noch kein Archiv",
			sansLongue: "Kein Video ist länger als drei Minuten.",
			archivesDe: "Archiv von {nom}",
			accesTitre: "Das YouTube-Archiv deiner gefolgten Kanäle",
			accesTexte: "Diese Seite liest youtube.com aus deinem Browser, ohne dein Konto und ohne Server. YouTube erhält die Namen der Kanäle, denen du folgst, um ihre Aufzeichnungen zu finden. Dein Browser fragt dich vorher um Erlaubnis.",
			rechargerPage: "Seite neu laden",
			autoriserAcces: "Zugriff auf YouTube erlauben",
			pasSuivie: "Du folgst {nom} nicht",
			videoSansChaine: "Dieses Video gehört zu keinem gefolgten Kanal",
			limiteSuivies: "Das Archiv beschränkt sich auf die Kanäle, denen du auf Twitch folgst. Für die anderen wird bei YouTube nichts abgefragt.",
			voirChaineTwitch: "Zum Twitch-Kanal",
			pageRatee: "Diese Seite konnte nicht angezeigt werden",
			imprevu: "Etwas Unerwartetes ist passiert.",
			afficherRepere: "Repère anzeigen",
			vue: "Gesehen",
			toutVu: "Alles gesehen",
			titreVu: "{titre}, schon gesehen",
			titreToutVu: "{titre}, alles gesehen",
			optionsPour: "Weitere Optionen für {titre}",
			videosAvant: "Vorherige Videos",
			videosApres: "Nächste Videos",
			video: "Video",
			lecteur: "YouTube-Player",
			nonLue: "YouTube spielt dieses Video hier nicht ab.",
			ouvrirLa: "Auf YouTube öffnen",
			archiveYT: "YouTube-Archiv",
			videoYT: "YouTube-Video",
			place: "Video {i} von {n}",
			ouvrirYT: "Auf YouTube öffnen",
			vueRetirer: "Gesehen: Häkchen entfernen",
			retirerCoche: "Häkchen entfernen",
			marquerVue: "Als gesehen markieren",
			marquerNonVue: "Als nicht gesehen markieren",
			lienCopie: "Link kopiert",
			partager: "Teilen",
			plusOptions: "Weitere Optionen",
			autresVideos: "Weitere Videos",
			memePlaylist: "In derselben Playlist",
			toutAfficher: "Alle anzeigen",
			copierLien: "Link kopieren",
			maListe: "Meine Liste",
			aReprendre: "Weiterschauen",
			reste: "noch {duree}",
			repriseOter: "Aus „Weiterschauen“ entfernen",
			plusTard: "Später ansehen",
			plusTardDe: "Später ansehen: {titre}",
			plusTardOter: "Aus „Später ansehen“ entfernen",
			depuisDebut: "Von Anfang an",
			titreCommence: "{titre}, zu {n} % gesehen",
			repriseA: "Die Wiedergabe geht bei {t} weiter, wo du aufgehört hast.",
			jai: "Ich habe",
			jaiTout: "alle Zeit der Welt",
			jaiAide: "Nur Videos zeigen, die in diese Zeit passen. Bei einem angefangenen Video zählt nur der Rest.",
			rienTient: "Kein Video passt in {duree}",
			surprends: "Überrasch mich",
			surprendsAide: "Startet ein Archivvideo, das du noch nie gesehen hast, zufällig aus deinen gefolgten Kanälen.",
			surpriseRien: "Diesmal wurde kein ungesehenes Archivvideo gefunden. Versuch es noch einmal: Dann werden andere Kanäle gezogen.",
			surpriseRienEn: "Diesmal wurde kein ungesehenes Archivvideo unter {duree} gefunden. Versuch es noch einmal oder nimm dir mehr Zeit.",
			surpriseAutre: "Ein anderes",
			momentGarder: "Moment merken",
			momentAide: "Merkt sich, was gerade passiert ist, auf Wunsch mit Notiz. Zu finden in „Meine Liste“.",
			momentGarde: "Moment bei {t} gemerkt",
			momentTot: "Früher beginnen",
			momentTard: "Später beginnen",
			momentNote: "Eine Notiz, wenn du magst",
			momentOter: "Moment entfernen",
			momentsGardes: "Gemerkte Momente",
			vosMots: "Deine Wörter",
			livesManques: "Verpasste Streams",
			livesManquesTexte: "Sie liefen, während du weg warst, und ihr Archiv ist online.",
			liveDu: "Stream vom {jour}",
			manqueOter: "Aus dieser Liste entfernen",
			entreGuillemets: "„{mot}“",
			motsRien: "Bisher sagt sie kein neues Archivvideo. Sobald es so weit ist, erscheint ein Hinweis bei „Archiv“.",
			motsOptions: "Optionen öffnen",
			motPassages: "Alle Stellen ({n})",
			motOter: "Hinweis entfernen",
			motDit: "Hier wird „{mot}“ gesagt",
			nouveau: "Neu",
			alertesN: "{n} {n|neues Archivvideo sagt|neue Archivvideos sagen} eines deiner Wörter",
			archivesAlertes: "Archiv, {n} {n|neues Archivvideo sagt|neue Archivvideos sagen} eines deiner Wörter",
			pausesSauter: "Pausen überspringen",
			pausesAide: "Wenn länger als eine halbe Minute niemand spricht, springt die Wiedergabe zur nächsten Stimme. Das gilt für alle Videos.",
			pausesCompte: "{n} {n|Pause|Pausen} zum Überspringen in diesem Video, insgesamt {duree}.",
			pausesAucune: "Keine lange Pause in diesem Video.",
			pausesMusique: "Hier läuft viel Musik: Es wird nichts übersprungen.",
			pausesMuette: "Dieses Video hat keine Untertitel: Die Pausen lassen sich nicht finden.",
			pausesPanne: "Die Untertitel konnten nicht gelesen werden.",
			doubleVoir: "Diesen Moment bei {nom} suchen",
			doubleAide: "Wenn ein Archivvideo von {nom} dieselbe Szene zeigt, läuft es neben diesem, auf die Sekunde genau.",
			doubleCherche: "Suche im Archiv von {nom}…",
			doubleAbsent: "Kein Archivvideo von {nom} zeigt diesen Moment.",
			doubleMuette: "Ohne Untertitel in diesem Video lässt sich derselbe Moment anderswo nicht finden.",
			doubleNom: "Zwei Blickwinkel",
			doubleSon: "Ton von",
			doubleCale: "Beide Videos laufen gemeinsam.",
			doubleDehors: "Diese Stelle ist nicht im Archivvideo von {nom}.",
			doubleRefus: "YouTube lässt das Video von {nom} hier nicht abspielen.",
			doubleOuvrir: "Archivvideo von {nom} öffnen",
			doubleFermer: "Zurück zu einem Video",
			pausePassee: "Pause übersprungen: {duree}",
			pauseRevenir: "Zurück",
			listeOrdre: "Zieh eine Karte, um sie zu verschieben, oder nutze ihr Menü „…“.",
			placerTete: "Ganz nach vorn",
			placerAvant: "Einen Platz nach vorn",
			placerApres: "Einen Platz nach hinten",
			placeListe: "{titre}: {i} von {n}",
			oterVues: "Gesehene Videos entfernen",
			suiteListe: "Als Nächstes in deiner Liste",
			listeVide: "Deine Liste ist leer",
			listeVideTexte: "Ein angefangenes Video kommt von selbst hierher und geht da weiter, wo du aufgehört hast. Um eines beiseitezulegen, fahr über seine Karte und klick auf das Lesezeichen. Auch die Momente, die du dir in einem Video merkst, landen hier.",
			jeux: "Spiele",
			decouvrir: "Entdecken",
			fondsCompte: "Aus den Archiven von {n} {n|Kanal|Kanälen}.",
			fondsLoin: "Weiter in die Vergangenheit",
			fondsLoinAide: "Liest bis zu zweihundert ältere Videos pro Kanal",
			jeuCompte: "{n} {n|Video|Videos} · {m} {m|Kanal|Kanäle}",
			tousJeux: "Alle Spiele",
			triJeu: "Name des Spiels",
			jeuMuet: "Twitch hat nicht geantwortet: Einige Spiele können fehlen.",
			jeuxRien: "Kein Spiel erkannt",
			jeuxRienTexte: "Ein Spiel bekommt seine Reihe, sobald zwei Videos seinen Namen im Titel tragen.",
			jeuVideos: "Alle Videos zu {jeu}",
			ceJour: "An diesem Tag",
			ceJourTexte: "Was deine Kanäle in früheren Jahren rund um den {jour} veröffentlicht haben.",
			jourRien: "Rund um dieses Datum ist in den gelesenen Archiven nichts.",
			jourPlus: "Frühere Jahre ansehen",
			duos: "Duos",
			duosTexte: "Videos, deren Titel einen anderen Kanal nennt, dem du folgst.",
			duosRien: "Kein Titel nennt einen anderen Kanal, dem du folgst.",
			duosTous: "Alle",
			duosN: "{n} {n|Duo|Duos}",
			avec: "mit {noms}",
			pasSaChaine: "Das ist nicht der richtige Kanal",
			partenaire: "Verifizierter Partner",
			pasDAutre: "YouTube findet keinen weiteren.",
			aucuneChaine: "YouTube findet keinen Kanal mit diesem Namen.",
			adresseYT: "YouTube-Adresse",
			ouCollez: "Oder füge die Adresse des Kanals oder einer Playlist ein",
			ajouter: "Hinzufügen",
			rechercheYT: "YouTube wird durchsucht …",
			choisissez: "Wähle den Kanal mit den Aufzeichnungen oder füge seine Adresse ein.",
			sansRediff: "Auf der Twitch-Seite nennt {nom} keinen eigenen YouTube-Kanal mit einer Playlist „VOD“, „rediff“ oder „replay“ oder mit vergangenen Livestreams. Auch die Suche auf YouTube hat keinen gefunden.",
			sansLien: "{nom} gibt auf der Twitch-Seite keinen YouTube-Link an, und kein gefundener Kanal verweist darauf.",
			chercherYT: "Auf YouTube suchen",
			bonneChaine: "Ist das der richtige Kanal?",
			sansAccord: "Ohne deine Zustimmung wird nichts hinzugefügt.",
			voir: "Ansehen",
			cestElle: "Das ist er",
			repereNom: "Repère: ein gesprochenes Wort suchen",
			reduire: "Repère einklappen",
			fermerRepere: "Repère schließen",
			repereDit: "Finde ein Wort, das im Archiv gesagt wurde, und springe direkt zu dem Moment.",
			videosPage: "{n} {n|Video|Videos} der Seite",
			playlistsPage: "{n} {n|Playlist|Playlists} der Seite",
			rienFouiller: "Nichts zu durchsuchen",
			rienTexte: "Die Seite zeigt noch kein Archiv, oder YouTube hat nicht geantwortet.",
			listesCoupees: "{n} {n|Playlist konnte|Playlists konnten} nicht vollständig gelesen werden.",
			videosPlus: "{n} {n|weiteres Video|weitere Videos} auf der Seite.",
			playlistsPlus: "{n} {n|weitere Playlist|weitere Playlists} auf der Seite.",
			chercherAussi: "Auch darin suchen",
			ecrivez: "Gib ein Wort ein: Repère findet den Moment, in dem es gesagt wird.",
			bulleTexte: "Finde die YouTube-Aufzeichnungen der Kanäle, denen du folgst, ohne Twitch zu verlassen. Um sie zu finden, werden die Namen dieser Kanäle an YouTube gesendet. Dein Browser fragt dich nach dem Zugriff auf youtube.com.",
			coupee: "Die Erweiterung wurde gerade aktualisiert. Lade diese Seite neu, um fortzufahren.",
			desactivees: "Das Archiv ist ausgeschaltet. Später einschalten: dieses Zahnrad, dann Optionen.",
			bulleTitre: "Dein YouTube-Archiv",
			autoriser: "Erlauben",
			nonMerci: "Nein danke",
			fermer: "Schließen",
			bulleNouveau: "Neu: dein YouTube-Archiv",
			panneBlocked: "YouTube findet dieses Netzwerk zu aktiv und bittet, langsamer zu machen. Versuch es in zehn Minuten erneut.",
			panneOffline: "YouTube ist nicht erreichbar. Prüfe deine Verbindung.",
			panneMissing: "Diese Seite gibt es auf YouTube nicht mehr, oder sie ist privat.",
			panneFormat: "YouTube hat etwas geändert: Die Erweiterung kann diese Seite nicht mehr lesen.",
			panneRetry: "YouTube hat nicht geantwortet. Versuch es gleich noch einmal.",
			dejaVue: "schon gesehen",
			dernieresArchives: "Neueste Archivvideos",
			moins: "Weniger Archivvideos",
			plus: "Mehr Archivvideos",
			pasAdresse: "Das ist keine Adresse eines YouTube-Kanals oder einer Playlist.",
			adresseInconnue: "YouTube kennt diese Adresse nicht.",
			detailListe: "Playlist, {videos}",
			detailListeMaj: "Playlist, {videos}, aktualisiert {quand}",
			detailListeVide: "Playlist ohne Archivvideos",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "keine Playlist",
			derniereVideo: "neuestes Video {quand}",
			sansRecente: "kein aktuelles Archivvideo",
			plusSuivie: "du folgst diesem Kanal nicht mehr",
			playlistsRediff: "{n} {n|Playlist|Playlists} mit Aufzeichnungen",
			rediffDirects: "Aufzeichnungen der Livestreams",
			twitchInconnue: "Kein Twitch-Kanal trägt diesen Namen.",
			pasSuivieNom: "Du folgst {nom} auf Twitch nicht: Das Archiv beschränkt sich auf die Kanäle, denen du folgst.",
			scopeVideo: "Video",
			scopePlaylist: "Playlist",
			scopeChannel: "Kanal",
			scopes: "Wo gesucht wird",
			placeholderWord: "Ein Wort, mehrere oder „ein Ausdruck“",
			placeholderMeaning: "Ein Thema, in deinen Worten",
			clear: "Löschen",
			optWhole: "Ganzes Wort",
			optWholeHelp: "Ignoriert längere Wörter: „Art“ findet nicht mehr „Artikel“.",
			optFuzzy: "Tolerantes Gehör",
			optFuzzyHelp: "Akzeptiert auch Schreibweisen, die fast gleich klingen: nützlich für Namen, die automatische Untertitel oft falsch schreiben.",
			optTranslate: "Übersetzen",
			optTranslateHelp: "Sucht auch die Übersetzung deiner Wörter in der Sprache des Videos.",
			optMeaning: "Nach Bedeutung",
			optMeaningHelp: "Findet ein Thema, auch wenn die genauen Wörter nicht fallen.",
			near: "Abstand zwischen den Wörtern",
			nearSeconds: "unter {s} s",
			nearAll: "ganzes Video",
			heardAs: "Auch gehört als",
			refuse: "„{word}“ nicht mehr suchen",
			alsoSearching: "Gesuchte Ausdrücke",
			relatedWords: "Oft im selben Moment gesagt",
			addWord: "Auch „{word}“ suchen",
			meaningNoAi: "Die KI von Chrome ist hier nicht verfügbar: Repère schlägt Wörter vor, die oft im selben Moment fallen.",
			meaningDownload: "Die KI von Chrome muss einmal heruntergeladen werden (mehrere GB).",
			meaningBusy: "Verwandte Ausdrücke werden gesucht …",
			download: "Herunterladen",
			downloading: "Download: {percent} %",
			translatedAs: "Übersetzt ins {lang}",
			translateDownload: "Die Übersetzung in diese Sprache ({lang}) erfordert einen kleinen Download.",
			translateNone: "Chrome kann auf diesem Computer nicht in diese Sprache ({lang}) übersetzen.",
			passages: "{n} {n|Stelle|Stellen}",
			inVideos: "in {n} {n|Video|Videos}",
			noResult: "Keine Stelle gefunden",
			noResultYet: "Bisher nichts …",
			noResultTips: "Versuch es mit einem einzigen Wort, einer anderen Form oder „Tolerantes Gehör“ bei Namen.",
			searching: "Suche läuft …",
			more: "{n} {n|weitere Stelle|weitere Stellen} anzeigen",
			moreVideos: "{n} {n|weiteres Video|weitere Videos} anzeigen",
			newTab: "Strg + Klick: neuer Tab",
			copyLink: "Zitat und Link kopieren",
			copied: "Kopiert",
			reel: "Nacheinander anhören",
			reelStop: "Stopp",
			reelNow: "Stelle {i} von {n}",
			previous: "Vorherige Stelle",
			next: "Nächste Stelle",
			suggestions: "Auffällige Wörter",
			suggestionsHint: "Die Wörter, die hier am häufigsten vorkommen",
			listing: "Videos werden aufgelistet … {n}",
			readProgress: "{done} / {total} Videos gelesen",
			readAll: "{n} {n|Video|Videos} gelesen",
			withoutCaptions: "{n} ohne Untertitel",
			failedCount: "{n} fehlgeschlagen",
			retry: "Erneut versuchen",
			pause: "Pause",
			resume: "Fortsetzen",
			readMore: "{n} weitere Videos lesen",
			readingCaptions: "Untertitel werden gelesen …",
			reload: "Untertitel neu lesen",
			noCaptions: "Dieses Video hat keine Untertitel",
			noCaptionsHelp: "Repère liest die Untertitel: Ohne sie kann es nichts finden. Ein neues Video kann später welche bekommen.",
			errorOffline: "YouTube ist nicht erreichbar. Prüfe die Verbindung und versuch es erneut.",
			errorBlocked: "YouTube bittet, langsamer zu machen. Warte ein paar Minuten und mach dann weiter: Nichts Gelesenes geht verloren.",
			errorMissing: "Nicht gefunden oder privat: Repère liest nur, was öffentlich ist.",
			errorFormat: "YouTube liefert die Untertitel jetzt anders. Ein Update der Erweiterung ist nötig.",
			errorRetry: "YouTube hat nicht richtig geantwortet. Versuch es erneut."
		},
		en: {
			archives: "Archives",
			vosArchives: "Your archives",
			playlists: "Playlists",
			dernieresVideos: "Latest videos",
			favoris: "Favorite channels",
			triVisites: "Most watched",
			triAbonnements: "Subscriptions first",
			abonne: "Subscribed",
			favorisVide: "No favorite channel yet",
			favorisVideTexte: "Stay at least five minutes on the page of a channel you follow: it will show up here, the most watched at the top. Your subscriptions are added on their own, but none is known yet.",
			favorisSans: "No archives from your favorite channels",
			favorisSansTexte: "Neither the channels you watch nor the ones you subscribe to have past broadcasts on YouTube.",
			toutesVideos: "All videos",
			directs: "Past live streams",
			chaineYoutube: "YouTube channel",
			trierPar: "Sort by",
			triDate: "Latest video added",
			triNom: "Streamer name",
			triNombre: "Number of videos",
			filtrerPar: "Filter by",
			toucheEntree: "Enter",
			chercheChaines: "Looking for YouTube channels: {fait} of {n} followed {n|channel|channels}…",
			compteChaines: "{n} followed {n|channel|channels}, {m} with archives",
			compteBorne: "{n} followed {n|channel|channels} (the most recent of {total}), {m} with archives",
			vosDernieres: "Your latest videos",
			dernieresMot: "Latest videos: {mot}",
			archivesMot: "Archives: {mot}",
			champArchives: "Playlist, streamer or spoken word",
			chercherDit: "Search for “{mot}” in what is said",
			lectureListe: "Reading the full list of your followed channels…",
			listeReprend: "incomplete list, reading will resume by itself.",
			listeIncomplete: "list may be incomplete.",
			relireMaintenant: "Read again now",
			relireSuivies: "Read my followed channels again",
			muettes: "{n} {n|channel|channels} did not answer: {noms}.",
			videVideos: "No video has this name",
			videListes: "No playlist has this name",
			videTexte: "Repère can look for it in what is said, video by video.",
			chercherMot: "Search for this word in what is said",
			illisibles: "The archives can’t be read",
			sansSuivie: "No followed channel is known yet",
			sansSuivieTexte: "Log in to Twitch and let the sidebar fill up: the archives of your followed channels will appear here.",
			aucuneArchive: "No archive found",
			aucuneTexte: "None of your followed channels mentions YouTube replays on its Twitch page. You can add one in the options of Cowlor’s Sidebar, under “YouTube archives”.",
			nVideos: "{n} {n|video|videos}",
			plusDeVideos: "more than {n} {n|video|videos}",
			nPlaylists: "{n} {n|playlist|playlists}",
			videosVues: "{fait}/{n} {n|video|videos} watched",
			majLe: "updated {quand}",
			majTete: "Updated {quand}",
			derniereTete: "Latest video {quand}",
			chaineInconnue: "This Twitch channel doesn’t exist",
			pageTwitch: "{nom}’s Twitch page",
			followers: "{n} followers",
			regarderLive: "Watch live",
			voirChaine: "View channel",
			navChaine: "Channel",
			navAccueil: "Home",
			navBio: "About",
			navClips: "Clips",
			navVideos: "Videos",
			navProgramme: "Schedule",
			navChat: "Chat",
			champListe: "A word spoken in this playlist",
			champChaine: "A word spoken in these archives",
			playlistNo: "Playlist {i}",
			chaineNo: "Channel {i}",
			attendue: "“{mot}” will be searched as soon as the page is ready…",
			sansVod: "From this main channel, only replays are shown.",
			chercherVod: "Look for their replay channel",
			listePartie: "This playlist is gone",
			autresPlaylists: "See the other playlists",
			toutLire: "Play all",
			ratees: "{n} {n|playlist|playlists} could not be read.",
			sansArchive: "This YouTube channel has no archive yet",
			sansLongue: "No video longer than three minutes.",
			archivesDe: "{nom}’s archives",
			accesTitre: "The YouTube archives of your followed channels",
			accesTexte: "This page reads youtube.com from your browser, without your account and without a server. YouTube receives the names of the channels you follow, to find their replays. Your browser asks for your permission first.",
			rechargerPage: "Reload the page",
			autoriserAcces: "Allow access to YouTube",
			pasSuivie: "You don’t follow {nom}",
			videoSansChaine: "This video isn’t linked to any channel you follow",
			limiteSuivies: "Archives are limited to the channels you follow on Twitch. Nothing is requested from YouTube for the others.",
			voirChaineTwitch: "View their Twitch channel",
			pageRatee: "This page could not be displayed",
			imprevu: "Something unexpected happened.",
			afficherRepere: "Show Repère",
			vue: "Watched",
			toutVu: "All watched",
			titreVu: "{titre}, already watched",
			titreToutVu: "{titre}, all watched",
			optionsPour: "More options for {titre}",
			videosAvant: "Previous videos",
			videosApres: "Next videos",
			video: "Video",
			lecteur: "YouTube player",
			nonLue: "YouTube can’t play this video here.",
			ouvrirLa: "Open it on YouTube",
			archiveYT: "YouTube archive",
			videoYT: "YouTube video",
			place: "video {i} of {n}",
			ouvrirYT: "Open on YouTube",
			vueRetirer: "Watched: remove the check mark",
			retirerCoche: "Remove the check mark",
			marquerVue: "Mark as watched",
			marquerNonVue: "Mark as not watched",
			lienCopie: "Link copied",
			partager: "Share",
			plusOptions: "More options",
			autresVideos: "Other videos",
			memePlaylist: "In the same playlist",
			toutAfficher: "View all",
			copierLien: "Copy link",
			maListe: "My list",
			aReprendre: "Continue watching",
			reste: "{duree} left",
			repriseOter: "Remove from “Continue watching”",
			plusTard: "Watch later",
			plusTardDe: "Watch later: {titre}",
			plusTardOter: "Remove from “Watch later”",
			depuisDebut: "From the beginning",
			titreCommence: "{titre}, {n}% watched",
			repriseA: "Playback resumes at {t}, where you left off.",
			jai: "I have",
			jaiTout: "plenty of time",
			jaiAide: "Keep only the videos that fit in this time. For one you have started, only what is left counts.",
			rienTient: "No video fits in {duree}",
			surprends: "Surprise me",
			surprendsAide: "Plays an archive you have never seen, picked at random from the channels you follow.",
			surpriseRien: "No unseen archive was found this time. Try again: other channels will be drawn.",
			surpriseRienEn: "No unseen archive under {duree} was found this time. Try again, or allow more time.",
			surpriseAutre: "Another one",
			momentGarder: "Save this moment",
			momentAide: "Saves what just happened, with a note if you like. Find it again in “My list”.",
			momentGarde: "Moment saved at {t}",
			momentTot: "Start earlier",
			momentTard: "Start later",
			momentNote: "A note, if you like",
			momentOter: "Remove this moment",
			momentsGardes: "Saved moments",
			vosMots: "Your words",
			livesManques: "Streams you missed",
			livesManquesTexte: "They happened while you were away, and their archive is online.",
			liveDu: "Stream of {jour}",
			manqueOter: "Remove from this list",
			entreGuillemets: "“{mot}”",
			motsRien: "No new archive says them so far. A badge will appear on “Archives” as soon as one does.",
			motsOptions: "Open the options",
			motPassages: "All mentions ({n})",
			motOter: "Remove this alert",
			motDit: "“{mot}” is said in it",
			nouveau: "New",
			alertesN: "{n} new {n|archive says|archives say} one of your words",
			archivesAlertes: "Archives, {n} new {n|archive says|archives say} one of your words",
			pausesSauter: "Skip breaks",
			pausesAide: "When nobody speaks for more than half a minute, playback moves on to the next voice. This applies to every video.",
			pausesCompte: "{n} {n|break|breaks} to skip in this video, {duree} in all.",
			pausesAucune: "No long break in this video.",
			pausesMusique: "Lots of music here: nothing is skipped.",
			pausesMuette: "This video has no captions, so its breaks cannot be found.",
			pausesPanne: "The captions could not be read.",
			doubleVoir: "Find this moment on {nom}’s side",
			doubleAide: "If one of {nom}’s archives shows the same scene, it plays next to this one, at the same second.",
			doubleCherche: "Searching {nom}’s archives…",
			doubleAbsent: "None of {nom}’s archives shows this moment.",
			doubleMuette: "Without captions on this video, the same moment cannot be found elsewhere.",
			doubleNom: "Two points of view",
			doubleSon: "Sound from",
			doubleCale: "Both videos play together.",
			doubleDehors: "This part is not in {nom}’s archive.",
			doubleRefus: "YouTube does not let {nom}’s video play here.",
			doubleOuvrir: "Open {nom}’s archive",
			doubleFermer: "Back to one video",
			pausePassee: "Break skipped: {duree}",
			pauseRevenir: "Go back",
			listeOrdre: "Drag a card to move it, or use its “…” menu.",
			placerTete: "Move to the top",
			placerAvant: "Move one place earlier",
			placerApres: "Move one place later",
			placeListe: "{titre}: {i} of {n}",
			oterVues: "Remove watched videos",
			suiteListe: "Next in your list",
			listeVide: "Your list is empty",
			listeVideTexte: "A video you have started comes here by itself, and resumes where you left it. To set one aside, hover over its card and click the bookmark. The moments you save during a video come here too.",
			jeux: "Games",
			decouvrir: "Discover",
			fondsCompte: "From the archives of {n} {n|channel|channels}.",
			fondsLoin: "Go further back in time",
			fondsLoinAide: "Reads up to two hundred older videos per channel",
			jeuCompte: "{n} {n|video|videos} · {m} {m|channel|channels}",
			tousJeux: "All games",
			triJeu: "Game name",
			jeuMuet: "Twitch did not answer: some games may be missing.",
			jeuxRien: "No game recognized",
			jeuxRienTexte: "A game gets its row as soon as two videos have its name in their title.",
			jeuVideos: "All {jeu} videos",
			ceJour: "On this day",
			ceJourTexte: "What your channels put online around {jour} in past years.",
			jourRien: "Nothing around this date in the archives read.",
			jourPlus: "See earlier years",
			duos: "Duos",
			duosTexte: "Videos whose title names another channel you follow.",
			duosRien: "No title names another channel you follow.",
			duosTous: "All",
			duosN: "{n} {n|duo|duos}",
			avec: "with {noms}",
			pasSaChaine: "This isn’t their channel",
			partenaire: "Verified partner",
			pasDAutre: "YouTube finds no other one.",
			aucuneChaine: "YouTube finds no channel with this name.",
			adresseYT: "YouTube address",
			ouCollez: "Or paste the address of their channel or of a playlist",
			ajouter: "Add",
			rechercheYT: "Searching YouTube…",
			choisissez: "Choose their replay channel, or paste its address.",
			sansRediff: "On their Twitch page, {nom} mentions no YouTube channel of their own with a “VOD”, “rediff” or “replay” playlist, or with past live streams. The search on YouTube found none either.",
			sansLien: "{nom} gives no YouTube link on their Twitch page, and no channel found links back to it.",
			chercherYT: "Search YouTube",
			bonneChaine: "Is this the right channel?",
			sansAccord: "Nothing is added without your consent.",
			voir: "View",
			cestElle: "That’s the one",
			repereNom: "Repère: search for a spoken word",
			reduire: "Collapse Repère",
			fermerRepere: "Close Repère",
			repereDit: "Find a word spoken in the archives and jump straight to the moment it is said.",
			videosPage: "{n} {n|video|videos} on this page",
			playlistsPage: "{n} {n|playlist|playlists} on this page",
			rienFouiller: "Nothing to search",
			rienTexte: "The page doesn’t show any archive yet, or YouTube did not answer.",
			listesCoupees: "{n} {n|playlist|playlists} could not be read in full.",
			videosPlus: "{n} more {n|video|videos} on this page.",
			playlistsPlus: "{n} more {n|playlist|playlists} on this page.",
			chercherAussi: "Search these too",
			ecrivez: "Type a word: Repère finds the moment it is spoken.",
			bulleTexte: "Find the YouTube replays of the channels you follow, without leaving Twitch. To find them, the names of these channels are sent to YouTube. Your browser will ask for access to youtube.com.",
			coupee: "The extension has just been updated. Reload this page to continue.",
			desactivees: "Archives are turned off. To turn them on later: this gear, then Options.",
			bulleTitre: "Your YouTube archives",
			autoriser: "Allow",
			nonMerci: "No thanks",
			fermer: "Close",
			bulleNouveau: "New: your YouTube archives",
			panneBlocked: "YouTube finds this network too active and asks to slow down. Try again in ten minutes.",
			panneOffline: "YouTube can’t be reached. Check your connection.",
			panneMissing: "This page no longer exists on YouTube, or it is private.",
			panneFormat: "YouTube changed something: the extension can no longer read this page.",
			panneRetry: "YouTube did not answer. Try again in a moment.",
			dejaVue: "already watched",
			dernieresArchives: "Latest archives",
			moins: "Fewer archives",
			plus: "More archives",
			pasAdresse: "This isn’t the address of a YouTube channel or playlist.",
			adresseInconnue: "YouTube doesn’t know this address.",
			detailListe: "playlist, {videos}",
			detailListeMaj: "playlist, {videos}, updated {quand}",
			detailListeVide: "playlist without archives",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "no playlist",
			derniereVideo: "latest video {quand}",
			sansRecente: "no recent archive",
			plusSuivie: "you no longer follow this channel",
			playlistsRediff: "{n} replay {n|playlist|playlists}",
			rediffDirects: "replays of their live streams",
			twitchInconnue: "No Twitch channel has this name.",
			pasSuivieNom: "You don’t follow {nom} on Twitch: archives are limited to the channels you follow.",
			scopeVideo: "Video",
			scopePlaylist: "Playlist",
			scopeChannel: "Channel",
			scopes: "Where to search",
			placeholderWord: "A word, several, or \"a phrase\"",
			placeholderMeaning: "A topic, in your own words",
			clear: "Clear",
			optWhole: "Whole word",
			optWholeHelp: "Skips longer words: “art” no longer finds “article”.",
			optFuzzy: "Forgiving ear",
			optFuzzyHelp: "Also accepts spellings that sound almost the same: handy for names, which automatic captions often get wrong.",
			optTranslate: "Translate",
			optTranslateHelp: "Also searches for your words translated into the language of the video.",
			optMeaning: "By meaning",
			optMeaningHelp: "Finds a topic even when the exact words are never spoken.",
			near: "Distance between words",
			nearSeconds: "under {s} s",
			nearAll: "whole video",
			heardAs: "Also heard as",
			refuse: "Stop searching for “{word}”",
			alsoSearching: "Expressions searched",
			relatedWords: "Often said at the same time",
			addWord: "Also search for “{word}”",
			meaningNoAi: "Chrome’s AI isn’t available here, so Repère suggests words often said at the same time.",
			meaningDownload: "Chrome’s AI needs a one-time download (several GB).",
			meaningBusy: "Looking for related expressions…",
			download: "Download",
			downloading: "Downloading: {percent}%",
			translatedAs: "Translated into {lang}",
			translateDownload: "Translating into this language ({lang}) needs a small download.",
			translateNone: "Chrome can’t translate into this language ({lang}) on this computer.",
			passages: "{n} {n|passage|passages}",
			inVideos: "in {n} {n|video|videos}",
			noResult: "Nothing found",
			noResultYet: "Nothing so far…",
			noResultTips: "Try a single word, another form, or “Forgiving ear” for a name.",
			searching: "Searching…",
			more: "Show {n} more {n|passage|passages}",
			moreVideos: "Show {n} more {n|video|videos}",
			newTab: "Ctrl + click: new tab",
			copyLink: "Copy quote and link",
			copied: "Copied",
			reel: "Play one after another",
			reelStop: "Stop",
			reelNow: "Passage {i} of {n}",
			previous: "Previous passage",
			next: "Next passage",
			suggestions: "Key words",
			suggestionsHint: "The words that come up most here",
			listing: "Listing videos… {n}",
			readProgress: "{done} / {total} videos read",
			readAll: "{n} {n|video|videos} read",
			withoutCaptions: "{n} without captions",
			failedCount: "{n} failed",
			retry: "Try again",
			pause: "Pause",
			resume: "Resume",
			readMore: "Read {n} more videos",
			readingCaptions: "Reading captions…",
			reload: "Read captions again",
			noCaptions: "This video has no captions",
			noCaptionsHelp: "Repère reads captions: without them it can’t find anything. A recent video may get some later.",
			errorOffline: "YouTube can’t be reached. Check your connection, then try again.",
			errorBlocked: "YouTube asks us to slow down. Wait a few minutes, then resume: nothing read so far is lost.",
			errorMissing: "Not found, or private: Repère only reads what is public.",
			errorFormat: "YouTube changed how it provides captions. Repère needs an update.",
			errorRetry: "YouTube didn’t answer properly. Try again."
		},
		es: {
			archives: "Archivo",
			vosArchives: "Tu archivo",
			playlists: "Listas",
			dernieresVideos: "Últimos vídeos",
			favoris: "Canales favoritos",
			triVisites: "Los más vistos",
			triAbonnements: "Suscripciones primero",
			abonne: "Suscrito",
			favorisVide: "Aún no hay ningún canal favorito",
			favorisVideTexte: "Quédate al menos cinco minutos en la página de un canal que sigues: aparecerá aquí, con el más visto arriba. Tus suscripciones se añaden solas, pero de momento no se conoce ninguna.",
			favorisSans: "Tus canales favoritos no tienen archivo",
			favorisSansTexte: "Ni los canales que ves ni los de tus suscripciones tienen redifusiones en YouTube.",
			toutesVideos: "Todos los vídeos",
			directs: "Repeticiones de los directos",
			chaineYoutube: "Canal de YouTube",
			trierPar: "Ordenar por",
			triDate: "Último vídeo añadido",
			triNom: "Nombre del streamer",
			triNombre: "Número de vídeos",
			filtrerPar: "Filtrar por",
			toucheEntree: "Intro",
			chercheChaines: "Buscando los canales de YouTube: {fait} de {n} {n|canal seguido|canales seguidos}…",
			compteChaines: "{n} {n|canal seguido|canales seguidos}, {m} con archivo",
			compteBorne: "{n} {n|canal seguido|canales seguidos} (los más recientes de {total}), {m} con archivo",
			vosDernieres: "Tus últimos vídeos",
			dernieresMot: "Últimos vídeos: {mot}",
			archivesMot: "Archivo: {mot}",
			champArchives: "Lista, streamer o palabra dicha",
			chercherDit: "Buscar «{mot}» en lo que se dice",
			lectureListe: "Leyendo la lista completa de tus canales seguidos…",
			listeReprend: "lista incompleta, la lectura se reanudará sola.",
			listeIncomplete: "la lista puede estar incompleta.",
			relireMaintenant: "Volver a leer ahora",
			relireSuivies: "Volver a leer mis canales seguidos",
			muettes: "{n} {n|canal no ha respondido|canales no han respondido}: {noms}.",
			videVideos: "Ningún vídeo tiene ese nombre",
			videListes: "Ninguna lista tiene ese nombre",
			videTexte: "Repère puede buscarlo en lo que se dice, vídeo por vídeo.",
			chercherMot: "Buscar esta palabra en lo que se dice",
			illisibles: "No se puede leer el archivo",
			sansSuivie: "Todavía no se conoce ningún canal seguido",
			sansSuivieTexte: "Inicia sesión en Twitch y deja que la barra lateral se llene: el archivo de tus canales seguidos aparecerá aquí.",
			aucuneArchive: "No se ha encontrado ningún archivo",
			aucuneTexte: "Ninguno de tus canales seguidos menciona repeticiones de YouTube en su página de Twitch. Puedes añadir uno en las opciones de Cowlor’s Sidebar, en «Archivo de YouTube».",
			nVideos: "{n} {n|vídeo|vídeos}",
			plusDeVideos: "más de {n} {n|vídeo|vídeos}",
			nPlaylists: "{n} {n|lista|listas}",
			videosVues: "{fait}/{n} {n|vídeo visto|vídeos vistos}",
			majLe: "actualizada {quand}",
			majTete: "Actualizada {quand}",
			derniereTete: "Último vídeo {quand}",
			chaineInconnue: "Este canal de Twitch no existe",
			pageTwitch: "Página de Twitch de {nom}",
			followers: "{n} seguidores",
			regarderLive: "Ver el directo",
			voirChaine: "Ver el canal",
			navChaine: "Canal",
			navAccueil: "Inicio",
			navBio: "Acerca de",
			navClips: "Clips",
			navVideos: "Vídeos",
			navProgramme: "Programación",
			navChat: "Chat",
			champListe: "Una palabra dicha en la lista",
			champChaine: "Una palabra dicha en su archivo",
			playlistNo: "Lista {i}",
			chaineNo: "Canal {i}",
			attendue: "«{mot}» se buscará en cuanto la página esté lista…",
			sansVod: "De su canal principal solo se muestran las repeticiones.",
			chercherVod: "Buscar su canal de repeticiones",
			listePartie: "Esta lista ya no está",
			autresPlaylists: "Ver las demás listas",
			toutLire: "Reproducir todo",
			ratees: "{n} {n|lista no se ha podido leer|listas no se han podido leer}.",
			sansArchive: "Este canal de YouTube aún no tiene archivo",
			sansLongue: "Ningún vídeo dura más de tres minutos.",
			archivesDe: "Archivo de {nom}",
			accesTitre: "El archivo de YouTube de tus canales seguidos",
			accesTexte: "Esta página lee youtube.com desde tu navegador, sin tu cuenta y sin servidor. YouTube recibe los nombres de los canales que sigues, para encontrar sus repeticiones. Tu navegador te pide permiso antes.",
			rechargerPage: "Recargar la página",
			autoriserAcces: "Permitir el acceso a YouTube",
			pasSuivie: "No sigues a {nom}",
			videoSansChaine: "Este vídeo no pertenece a ningún canal que sigas",
			limiteSuivies: "El archivo se limita a los canales que sigues en Twitch. No se pide nada a YouTube para los demás.",
			voirChaineTwitch: "Ver su canal de Twitch",
			pageRatee: "No se ha podido mostrar esta página",
			imprevu: "Ha ocurrido algo imprevisto.",
			afficherRepere: "Mostrar Repère",
			vue: "Visto",
			toutVu: "Todo visto",
			titreVu: "{titre}, ya visto",
			titreToutVu: "{titre}, todo visto",
			optionsPour: "Más opciones para {titre}",
			videosAvant: "Vídeos anteriores",
			videosApres: "Vídeos siguientes",
			video: "Vídeo",
			lecteur: "Reproductor de YouTube",
			nonLue: "YouTube no reproduce este vídeo aquí.",
			ouvrirLa: "Abrirlo en YouTube",
			archiveYT: "Archivo de YouTube",
			videoYT: "Vídeo de YouTube",
			place: "vídeo {i} de {n}",
			ouvrirYT: "Abrir en YouTube",
			vueRetirer: "Visto: quitar la marca",
			retirerCoche: "Quitar la marca",
			marquerVue: "Marcar como visto",
			marquerNonVue: "Marcar como no visto",
			lienCopie: "Enlace copiado",
			partager: "Compartir",
			plusOptions: "Más opciones",
			autresVideos: "Otros vídeos",
			memePlaylist: "En la misma lista",
			toutAfficher: "Ver todo",
			copierLien: "Copiar el enlace",
			maListe: "Mi lista",
			aReprendre: "Seguir viendo",
			reste: "quedan {duree}",
			repriseOter: "Quitar de «Seguir viendo»",
			plusTard: "Ver más tarde",
			plusTardDe: "Ver más tarde: {titre}",
			plusTardOter: "Quitar de «Ver más tarde»",
			depuisDebut: "Desde el principio",
			titreCommence: "{titre}, visto al {n} %",
			repriseA: "La reproducción sigue en {t}, donde la dejaste.",
			jai: "Tengo",
			jaiTout: "todo el tiempo",
			jaiAide: "Mostrar solo los vídeos que caben en ese tiempo. De uno ya empezado, cuenta lo que queda por ver.",
			rienTient: "Ningún vídeo cabe en {duree}",
			surprends: "Sorpréndeme",
			surprendsAide: "Reproduce una repetición que nunca has visto, al azar entre los canales que sigues.",
			surpriseRien: "Esta vez no se ha encontrado ninguna repetición sin ver. Prueba otra vez: saldrán otros canales.",
			surpriseRienEn: "Esta vez no se ha encontrado ninguna repetición sin ver de menos de {duree}. Prueba otra vez o elige más tiempo.",
			surpriseAutre: "Otra",
			momentGarder: "Guardar este momento",
			momentAide: "Guarda lo que acaba de pasar, con una nota si quieres. Lo encontrarás en «Mi lista».",
			momentGarde: "Momento guardado en {t}",
			momentTot: "Empezar antes",
			momentTard: "Empezar después",
			momentNote: "Una nota, si quieres",
			momentOter: "Quitar este momento",
			momentsGardes: "Momentos guardados",
			vosMots: "Tus palabras",
			livesManques: "Directos que te perdiste",
			livesManquesTexte: "Ocurrieron en tu ausencia, y su archivo ya está en línea.",
			liveDu: "Directo del {jour}",
			manqueOter: "Quitar de esta lista",
			entreGuillemets: "«{mot}»",
			motsRien: "Por ahora ningún archivo nuevo las pronuncia. Aparecerá un aviso en «Archivo» en cuanto ocurra.",
			motsOptions: "Abrir las opciones",
			motPassages: "Todos los momentos ({n})",
			motOter: "Quitar este aviso",
			motDit: "Se pronuncia «{mot}»",
			nouveau: "Nuevo",
			alertesN: "{n} {n|archivo nuevo dice|archivos nuevos dicen} una de tus palabras",
			archivesAlertes: "Archivo, {n} {n|archivo nuevo dice|archivos nuevos dicen} una de tus palabras",
			pausesSauter: "Saltar las pausas",
			pausesAide: "Cuando nadie habla durante más de medio minuto, la reproducción pasa a la siguiente voz. Vale para todos los vídeos.",
			pausesCompte: "{n} {n|pausa|pausas} para saltar en este vídeo, {duree} en total.",
			pausesAucune: "Ninguna pausa larga en este vídeo.",
			pausesMusique: "Aquí hay mucha música: no se salta nada.",
			pausesMuette: "Este vídeo no tiene subtítulos: no se pueden encontrar las pausas.",
			pausesPanne: "No se pudieron leer los subtítulos.",
			doubleVoir: "Buscar este momento en {nom}",
			doubleAide: "Si un archivo de {nom} muestra la misma escena, se reproduce junto a este, en el mismo segundo.",
			doubleCherche: "Buscando en los archivos de {nom}…",
			doubleAbsent: "Ningún archivo de {nom} muestra este momento.",
			doubleMuette: "Sin subtítulos en este vídeo, no se puede encontrar el mismo momento en otro.",
			doubleNom: "Dos puntos de vista",
			doubleSon: "Sonido de",
			doubleCale: "Los dos vídeos avanzan juntos.",
			doubleDehors: "Esta parte no está en el archivo de {nom}.",
			doubleRefus: "YouTube no permite reproducir aquí el vídeo de {nom}.",
			doubleOuvrir: "Abrir el archivo de {nom}",
			doubleFermer: "Volver a un solo vídeo",
			pausePassee: "Pausa saltada: {duree}",
			pauseRevenir: "Volver",
			listeOrdre: "Arrastra una tarjeta para cambiarla de sitio, o usa su menú «…».",
			placerTete: "Poner al principio",
			placerAvant: "Adelantar un puesto",
			placerApres: "Atrasar un puesto",
			placeListe: "{titre}: {i} de {n}",
			oterVues: "Quitar los vídeos vistos",
			suiteListe: "Lo siguiente en tu lista",
			listeVide: "Tu lista está vacía",
			listeVideTexte: "Un vídeo empezado llega aquí solo y sigue donde lo dejaste. Para apartar uno, pasa el ratón por su tarjeta y haz clic en el marcador. Los momentos que guardas durante un vídeo también llegan aquí.",
			jeux: "Juegos",
			decouvrir: "Descubrir",
			fondsCompte: "A partir de los archivos de {n} {n|canal|canales}.",
			fondsLoin: "Ir más atrás en el tiempo",
			fondsLoinAide: "Lee hasta doscientos vídeos más antiguos por canal",
			jeuCompte: "{n} {n|vídeo|vídeos} · {m} {m|canal|canales}",
			tousJeux: "Todos los juegos",
			triJeu: "Nombre del juego",
			jeuMuet: "Twitch no ha respondido: pueden faltar juegos.",
			jeuxRien: "Ningún juego reconocido",
			jeuxRienTexte: "Un juego tiene su fila en cuanto dos vídeos llevan su nombre en el título.",
			jeuVideos: "Todos los vídeos de {jeu}",
			ceJour: "Tal día como hoy",
			ceJourTexte: "Lo que tus canales publicaron en torno al {jour} en años anteriores.",
			jourRien: "Nada en torno a esta fecha en los archivos leídos.",
			jourPlus: "Ver los años anteriores",
			duos: "Dúos",
			duosTexte: "Los vídeos cuyo título nombra a otro canal que sigues.",
			duosRien: "Ningún título nombra a otro canal que sigues.",
			duosTous: "Todos",
			duosN: "{n} {n|dúo|dúos}",
			avec: "con {noms}",
			pasSaChaine: "No es su canal",
			partenaire: "Partner verificado",
			pasDAutre: "YouTube no encuentra ningún otro.",
			aucuneChaine: "YouTube no encuentra ningún canal con ese nombre.",
			adresseYT: "Dirección de YouTube",
			ouCollez: "O pega la dirección de su canal o de una lista",
			ajouter: "Añadir",
			rechercheYT: "Buscando en YouTube…",
			choisissez: "Elige su canal de repeticiones o pega su dirección.",
			sansRediff: "En su página de Twitch, {nom} no menciona ningún canal de YouTube propio con una lista «VOD», «rediff» o «replay», ni con directos pasados. La búsqueda en YouTube tampoco ha encontrado ninguno.",
			sansLien: "{nom} no da ningún enlace de YouTube en su página de Twitch, y ningún canal encontrado enlaza a ella.",
			chercherYT: "Buscar en YouTube",
			bonneChaine: "¿Es el canal correcto?",
			sansAccord: "No se añade nada sin tu permiso.",
			voir: "Ver",
			cestElle: "Es este",
			repereNom: "Repère: buscar una palabra dicha",
			reduire: "Contraer Repère",
			fermerRepere: "Cerrar Repère",
			repereDit: "Encuentra una palabra dicha en el archivo y ve directo al momento en que se dice.",
			videosPage: "{n} {n|vídeo|vídeos} de la página",
			playlistsPage: "{n} {n|lista|listas} de la página",
			rienFouiller: "Nada donde buscar",
			rienTexte: "La página aún no muestra ningún archivo, o YouTube no ha respondido.",
			listesCoupees: "{n} {n|lista no se ha podido leer entera|listas no se han podido leer enteras}.",
			videosPlus: "{n} {n|vídeo|vídeos} más en la página.",
			playlistsPlus: "{n} {n|lista|listas} más en la página.",
			chercherAussi: "Buscar también ahí",
			ecrivez: "Escribe una palabra: Repère encuentra el momento en que se dice.",
			bulleTexte: "Encuentra las repeticiones en YouTube de los canales que sigues, sin salir de Twitch. Para encontrarlas, se envían a YouTube los nombres de esos canales. Tu navegador te pedirá acceso a youtube.com.",
			coupee: "La extensión acaba de actualizarse. Recarga esta página para continuar.",
			desactivees: "El archivo está desactivado. Para activarlo más tarde: este engranaje y luego Opciones.",
			bulleTitre: "Tu archivo de YouTube",
			autoriser: "Permitir",
			nonMerci: "No, gracias",
			fermer: "Cerrar",
			bulleNouveau: "Nuevo: tu archivo de YouTube",
			panneBlocked: "YouTube cree que esta red está demasiado activa y pide ir más despacio. Inténtalo de nuevo en diez minutos.",
			panneOffline: "No se puede acceder a YouTube. Comprueba tu conexión.",
			panneMissing: "Esta página ya no existe en YouTube, o es privada.",
			panneFormat: "YouTube ha cambiado algo: la extensión ya no sabe leer esta página.",
			panneRetry: "YouTube no ha respondido. Inténtalo de nuevo en un momento.",
			dejaVue: "ya visto",
			dernieresArchives: "Últimos archivos",
			moins: "Menos archivos",
			plus: "Más archivos",
			pasAdresse: "No es la dirección de un canal o una lista de YouTube.",
			adresseInconnue: "YouTube no conoce esta dirección.",
			detailListe: "lista, {videos}",
			detailListeMaj: "lista, {videos}, actualizada {quand}",
			detailListeVide: "lista sin archivos",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "ninguna lista",
			derniereVideo: "último vídeo {quand}",
			sansRecente: "ningún archivo reciente",
			plusSuivie: "ya no sigues este canal",
			playlistsRediff: "{n} {n|lista|listas} de repeticiones",
			rediffDirects: "repeticiones de sus directos",
			twitchInconnue: "Ningún canal de Twitch tiene ese nombre.",
			pasSuivieNom: "No sigues a {nom} en Twitch: el archivo se limita a los canales que sigues.",
			scopeVideo: "Vídeo",
			scopePlaylist: "Lista",
			scopeChannel: "Canal",
			scopes: "Dónde buscar",
			placeholderWord: "Una palabra, varias o \"una expresión\"",
			placeholderMeaning: "Un tema, con tus palabras",
			clear: "Borrar",
			optWhole: "Palabra completa",
			optWholeHelp: "Ignora las palabras más largas: «sol» ya no encuentra «soldado».",
			optFuzzy: "Oído tolerante",
			optFuzzyHelp: "Acepta también grafías que suenan casi igual: útil para los nombres propios, que los subtítulos automáticos suelen escribir mal.",
			optTranslate: "Traducir",
			optTranslateHelp: "Busca también la traducción de tus palabras en el idioma del vídeo.",
			optMeaning: "Por significado",
			optMeaningHelp: "Busca un tema aunque no se digan las palabras exactas.",
			near: "Distancia entre las palabras",
			nearSeconds: "menos de {s} s",
			nearAll: "todo el vídeo",
			heardAs: "También oído como",
			refuse: "Dejar de buscar «{word}»",
			alsoSearching: "Expresiones buscadas",
			relatedWords: "Se dice a menudo a la vez",
			addWord: "Buscar también «{word}»",
			meaningNoAi: "La IA de Chrome no está disponible aquí: Repère propone las palabras que suelen decirse en el mismo momento.",
			meaningDownload: "La IA de Chrome debe descargarse una vez (varios GB).",
			meaningBusy: "Buscando expresiones parecidas…",
			download: "Descargar",
			downloading: "Descarga: {percent} %",
			translatedAs: "Traducido al {lang}",
			translateDownload: "Traducir a este idioma ({lang}) requiere una pequeña descarga.",
			translateNone: "Chrome no puede traducir a este idioma ({lang}) en este ordenador.",
			passages: "{n} {n|pasaje|pasajes}",
			inVideos: "en {n} {n|vídeo|vídeos}",
			noResult: "Ningún pasaje encontrado",
			noResultYet: "Nada por ahora…",
			noResultTips: "Prueba con una sola palabra, otra forma u «Oído tolerante» para un nombre propio.",
			searching: "Buscando…",
			more: "Mostrar {n} {n|pasaje|pasajes} más",
			moreVideos: "Mostrar {n} {n|vídeo|vídeos} más",
			newTab: "Ctrl + clic: pestaña nueva",
			copyLink: "Copiar la cita y el enlace",
			copied: "Copiado",
			reel: "Escuchar seguido",
			reelStop: "Parar",
			reelNow: "Pasaje {i} de {n}",
			previous: "Pasaje anterior",
			next: "Pasaje siguiente",
			suggestions: "Palabras destacadas",
			suggestionsHint: "Las palabras que más se repiten aquí",
			listing: "Listando los vídeos… {n}",
			readProgress: "{done} / {total} vídeos leídos",
			readAll: "{n} {n|vídeo leído|vídeos leídos}",
			withoutCaptions: "{n} sin subtítulos",
			failedCount: "{n} {n|fallo|fallos}",
			retry: "Reintentar",
			pause: "Pausa",
			resume: "Reanudar",
			readMore: "Leer {n} vídeos más",
			readingCaptions: "Leyendo los subtítulos…",
			reload: "Volver a leer los subtítulos",
			noCaptions: "Este vídeo no tiene subtítulos",
			noCaptionsHelp: "Repère lee los subtítulos: sin ellos no puede encontrar nada. Un vídeo reciente puede recibirlos más tarde.",
			errorOffline: "No se puede acceder a YouTube. Comprueba la conexión e inténtalo de nuevo.",
			errorBlocked: "YouTube pide ir más despacio. Espera unos minutos y reanuda: nada de lo leído se pierde.",
			errorMissing: "No encontrado o privado: Repère solo lee lo que es público.",
			errorFormat: "YouTube ha cambiado su forma de dar los subtítulos. Hace falta una actualización de la extensión.",
			errorRetry: "YouTube no ha respondido correctamente. Inténtalo de nuevo."
		},
		es_419: {
			archives: "Archivo",
			vosArchives: "Tu archivo",
			playlists: "Listas",
			dernieresVideos: "Últimos videos",
			favoris: "Canales favoritos",
			triVisites: "Los más vistos",
			triAbonnements: "Suscripciones primero",
			abonne: "Suscrito",
			favorisVide: "Todavía no hay ningún canal favorito",
			favorisVideTexte: "Quédate al menos cinco minutos en la página de un canal que sigues: aparecerá aquí, con el más visto arriba. Tus suscripciones se agregan solas, pero por ahora no se conoce ninguna.",
			favorisSans: "Tus canales favoritos no tienen archivo",
			favorisSansTexte: "Ni los canales que ves ni los de tus suscripciones tienen retransmisiones en YouTube.",
			toutesVideos: "Todos los videos",
			directs: "Repeticiones de las transmisiones en vivo",
			chaineYoutube: "Canal de YouTube",
			trierPar: "Ordenar por",
			triDate: "Último video agregado",
			triNom: "Nombre del streamer",
			triNombre: "Número de videos",
			filtrerPar: "Filtrar por",
			toucheEntree: "Enter",
			chercheChaines: "Buscando los canales de YouTube: {fait} de {n} {n|canal seguido|canales seguidos}…",
			compteChaines: "{n} {n|canal seguido|canales seguidos}, {m} con archivo",
			compteBorne: "{n} {n|canal seguido|canales seguidos} (los más recientes de {total}), {m} con archivo",
			vosDernieres: "Tus últimos videos",
			dernieresMot: "Últimos videos: {mot}",
			archivesMot: "Archivo: {mot}",
			champArchives: "Lista, streamer o palabra dicha",
			chercherDit: "Buscar «{mot}» en lo que se dice",
			lectureListe: "Leyendo la lista completa de tus canales seguidos…",
			listeReprend: "lista incompleta, la lectura se reanudará sola.",
			listeIncomplete: "la lista puede estar incompleta.",
			relireMaintenant: "Volver a leer ahora",
			relireSuivies: "Volver a leer mis canales seguidos",
			muettes: "{n} {n|canal no respondió|canales no respondieron}: {noms}.",
			videVideos: "Ningún video tiene ese nombre",
			videListes: "Ninguna lista tiene ese nombre",
			videTexte: "Repère puede buscarlo en lo que se dice, video por video.",
			chercherMot: "Buscar esta palabra en lo que se dice",
			illisibles: "No se puede leer el archivo",
			sansSuivie: "Todavía no se conoce ningún canal seguido",
			sansSuivieTexte: "Inicia sesión en Twitch y deja que la barra lateral se llene: el archivo de tus canales seguidos aparecerá aquí.",
			aucuneArchive: "No se encontró ningún archivo",
			aucuneTexte: "Ninguno de tus canales seguidos menciona repeticiones de YouTube en su página de Twitch. Puedes agregar uno en las opciones de Cowlor’s Sidebar, en «Archivo de YouTube».",
			nVideos: "{n} {n|video|videos}",
			plusDeVideos: "más de {n} {n|video|videos}",
			nPlaylists: "{n} {n|lista|listas}",
			videosVues: "{fait}/{n} {n|video visto|videos vistos}",
			majLe: "actualizada {quand}",
			majTete: "Actualizada {quand}",
			derniereTete: "Último video {quand}",
			chaineInconnue: "Este canal de Twitch no existe",
			pageTwitch: "Página de Twitch de {nom}",
			followers: "{n} seguidores",
			regarderLive: "Ver en vivo",
			voirChaine: "Ver el canal",
			navChaine: "Canal",
			navAccueil: "Inicio",
			navBio: "Acerca de",
			navClips: "Clips",
			navVideos: "Videos",
			navProgramme: "Programación",
			navChat: "Chat",
			champListe: "Una palabra dicha en la lista",
			champChaine: "Una palabra dicha en su archivo",
			playlistNo: "Lista {i}",
			chaineNo: "Canal {i}",
			attendue: "«{mot}» se buscará en cuanto la página esté lista…",
			sansVod: "De su canal principal solo se muestran las repeticiones.",
			chercherVod: "Buscar su canal de repeticiones",
			listePartie: "Esta lista ya no está",
			autresPlaylists: "Ver las demás listas",
			toutLire: "Reproducir todo",
			ratees: "{n} {n|lista no se pudo leer|listas no se pudieron leer}.",
			sansArchive: "Este canal de YouTube aún no tiene archivo",
			sansLongue: "Ningún video dura más de tres minutos.",
			archivesDe: "Archivo de {nom}",
			accesTitre: "El archivo de YouTube de tus canales seguidos",
			accesTexte: "Esta página lee youtube.com desde tu navegador, sin tu cuenta y sin servidor. YouTube recibe los nombres de los canales que sigues, para encontrar sus repeticiones. Tu navegador te pide permiso antes.",
			rechargerPage: "Recargar la página",
			autoriserAcces: "Permitir el acceso a YouTube",
			pasSuivie: "No sigues a {nom}",
			videoSansChaine: "Este video no pertenece a ningún canal que sigas",
			limiteSuivies: "El archivo se limita a los canales que sigues en Twitch. No se pide nada a YouTube para los demás.",
			voirChaineTwitch: "Ver su canal de Twitch",
			pageRatee: "No se pudo mostrar esta página",
			imprevu: "Ocurrió algo imprevisto.",
			afficherRepere: "Mostrar Repère",
			vue: "Visto",
			toutVu: "Todo visto",
			titreVu: "{titre}, ya visto",
			titreToutVu: "{titre}, todo visto",
			optionsPour: "Más opciones para {titre}",
			videosAvant: "Videos anteriores",
			videosApres: "Videos siguientes",
			video: "Video",
			lecteur: "Reproductor de YouTube",
			nonLue: "YouTube no reproduce este video aquí.",
			ouvrirLa: "Abrirlo en YouTube",
			archiveYT: "Archivo de YouTube",
			videoYT: "Video de YouTube",
			place: "video {i} de {n}",
			ouvrirYT: "Abrir en YouTube",
			vueRetirer: "Visto: quitar la marca",
			retirerCoche: "Quitar la marca",
			marquerVue: "Marcar como visto",
			marquerNonVue: "Marcar como no visto",
			lienCopie: "Enlace copiado",
			partager: "Compartir",
			plusOptions: "Más opciones",
			autresVideos: "Otros videos",
			memePlaylist: "En la misma lista",
			toutAfficher: "Ver todo",
			copierLien: "Copiar el enlace",
			maListe: "Mi lista",
			aReprendre: "Seguir viendo",
			reste: "quedan {duree}",
			repriseOter: "Quitar de “Seguir viendo”",
			plusTard: "Ver más tarde",
			plusTardDe: "Ver más tarde: {titre}",
			plusTardOter: "Quitar de “Ver más tarde”",
			depuisDebut: "Desde el principio",
			titreCommence: "{titre}, visto al {n} %",
			repriseA: "La reproducción sigue en {t}, donde la dejaste.",
			jai: "Tengo",
			jaiTout: "todo el tiempo",
			jaiAide: "Mostrar solo los videos que caben en ese tiempo. De uno ya empezado, cuenta lo que queda por ver.",
			rienTient: "Ningún video cabe en {duree}",
			surprends: "Sorpréndeme",
			surprendsAide: "Reproduce una repetición que nunca viste, al azar entre los canales que sigues.",
			surpriseRien: "Esta vez no se encontró ninguna repetición sin ver. Prueba otra vez: saldrán otros canales.",
			surpriseRienEn: "Esta vez no se encontró ninguna repetición sin ver de menos de {duree}. Prueba otra vez o elige más tiempo.",
			surpriseAutre: "Otra",
			momentGarder: "Guardar este momento",
			momentAide: "Guarda lo que acaba de pasar, con una nota si quieres. Lo encontrarás en “Mi lista”.",
			momentGarde: "Momento guardado en {t}",
			momentTot: "Empezar antes",
			momentTard: "Empezar después",
			momentNote: "Una nota, si quieres",
			momentOter: "Quitar este momento",
			momentsGardes: "Momentos guardados",
			vosMots: "Tus palabras",
			livesManques: "Directos que te perdiste",
			livesManquesTexte: "Ocurrieron en tu ausencia, y su archivo ya está en línea.",
			liveDu: "Directo del {jour}",
			manqueOter: "Quitar de esta lista",
			entreGuillemets: "«{mot}»",
			motsRien: "Por ahora ningún archivo nuevo las pronuncia. Aparecerá un aviso en «Archivo» en cuanto ocurra.",
			motsOptions: "Abrir las opciones",
			motPassages: "Todos los momentos ({n})",
			motOter: "Quitar este aviso",
			motDit: "Se pronuncia «{mot}»",
			nouveau: "Nuevo",
			alertesN: "{n} {n|archivo nuevo dice|archivos nuevos dicen} una de tus palabras",
			archivesAlertes: "Archivo, {n} {n|archivo nuevo dice|archivos nuevos dicen} una de tus palabras",
			pausesSauter: "Saltar las pausas",
			pausesAide: "Cuando nadie habla durante más de medio minuto, la reproducción pasa a la siguiente voz. Vale para todos los videos.",
			pausesCompte: "{n} {n|pausa|pausas} para saltar en este video, {duree} en total.",
			pausesAucune: "Ninguna pausa larga en este video.",
			pausesMusique: "Aquí hay mucha música: no se salta nada.",
			pausesMuette: "Este video no tiene subtítulos: no se pueden encontrar las pausas.",
			pausesPanne: "No se pudieron leer los subtítulos.",
			doubleVoir: "Buscar este momento en {nom}",
			doubleAide: "Si un archivo de {nom} muestra la misma escena, se reproduce junto a este, en el mismo segundo.",
			doubleCherche: "Buscando en los archivos de {nom}…",
			doubleAbsent: "Ningún archivo de {nom} muestra este momento.",
			doubleMuette: "Sin subtítulos en este video, no se puede encontrar el mismo momento en otro.",
			doubleNom: "Dos puntos de vista",
			doubleSon: "Sonido de",
			doubleCale: "Los dos videos avanzan juntos.",
			doubleDehors: "Esta parte no está en el archivo de {nom}.",
			doubleRefus: "YouTube no permite reproducir aquí el video de {nom}.",
			doubleOuvrir: "Abrir el archivo de {nom}",
			doubleFermer: "Volver a un solo video",
			pausePassee: "Pausa saltada: {duree}",
			pauseRevenir: "Volver",
			listeOrdre: "Arrastra una tarjeta para cambiarla de lugar, o usa su menú “…”.",
			placerTete: "Poner al principio",
			placerAvant: "Adelantar un puesto",
			placerApres: "Atrasar un puesto",
			placeListe: "{titre}: {i} de {n}",
			oterVues: "Quitar los videos vistos",
			suiteListe: "Lo siguiente en tu lista",
			listeVide: "Tu lista está vacía",
			listeVideTexte: "Un video empezado llega aquí solo y sigue donde lo dejaste. Para apartar uno, pasa el mouse por su tarjeta y haz clic en el marcador. Los momentos que guardas durante un video también llegan aquí.",
			jeux: "Juegos",
			decouvrir: "Descubrir",
			fondsCompte: "A partir de los archivos de {n} {n|canal|canales}.",
			fondsLoin: "Ir más atrás en el tiempo",
			fondsLoinAide: "Lee hasta doscientos videos más antiguos por canal",
			jeuCompte: "{n} {n|video|videos} · {m} {m|canal|canales}",
			tousJeux: "Todos los juegos",
			triJeu: "Nombre del juego",
			jeuMuet: "Twitch no respondió: pueden faltar juegos.",
			jeuxRien: "Ningún juego reconocido",
			jeuxRienTexte: "Un juego tiene su fila en cuanto dos videos llevan su nombre en el título.",
			jeuVideos: "Todos los videos de {jeu}",
			ceJour: "Un día como hoy",
			ceJourTexte: "Lo que tus canales publicaron cerca del {jour} en años anteriores.",
			jourRien: "Nada cerca de esta fecha en los archivos leídos.",
			jourPlus: "Ver los años anteriores",
			duos: "Dúos",
			duosTexte: "Los videos cuyo título nombra a otro canal que sigues.",
			duosRien: "Ningún título nombra a otro canal que sigues.",
			duosTous: "Todos",
			duosN: "{n} {n|dúo|dúos}",
			avec: "con {noms}",
			pasSaChaine: "No es su canal",
			partenaire: "Partner verificado",
			pasDAutre: "YouTube no encuentra ningún otro.",
			aucuneChaine: "YouTube no encuentra ningún canal con ese nombre.",
			adresseYT: "Dirección de YouTube",
			ouCollez: "O pega la dirección de su canal o de una lista",
			ajouter: "Agregar",
			rechercheYT: "Buscando en YouTube…",
			choisissez: "Elige su canal de repeticiones o pega su dirección.",
			sansRediff: "En su página de Twitch, {nom} no menciona ningún canal de YouTube propio con una lista «VOD», «rediff» o «replay», ni con transmisiones pasadas. La búsqueda en YouTube tampoco encontró ninguno.",
			sansLien: "{nom} no da ningún enlace de YouTube en su página de Twitch, y ningún canal encontrado enlaza a ella.",
			chercherYT: "Buscar en YouTube",
			bonneChaine: "¿Es el canal correcto?",
			sansAccord: "No se agrega nada sin tu permiso.",
			voir: "Ver",
			cestElle: "Es este",
			repereNom: "Repère: buscar una palabra dicha",
			reduire: "Contraer Repère",
			fermerRepere: "Cerrar Repère",
			repereDit: "Encuentra una palabra dicha en el archivo y ve directo al momento en que se dice.",
			videosPage: "{n} {n|video|videos} de la página",
			playlistsPage: "{n} {n|lista|listas} de la página",
			rienFouiller: "Nada donde buscar",
			rienTexte: "La página aún no muestra ningún archivo, o YouTube no respondió.",
			listesCoupees: "{n} {n|lista no se pudo leer entera|listas no se pudieron leer enteras}.",
			videosPlus: "{n} {n|video|videos} más en la página.",
			playlistsPlus: "{n} {n|lista|listas} más en la página.",
			chercherAussi: "Buscar también ahí",
			ecrivez: "Escribe una palabra: Repère encuentra el momento en que se dice.",
			bulleTexte: "Encuentra las repeticiones en YouTube de los canales que sigues, sin salir de Twitch. Para encontrarlas, se envían a YouTube los nombres de esos canales. Tu navegador te pedirá acceso a youtube.com.",
			coupee: "La extensión acaba de actualizarse. Recarga esta página para continuar.",
			desactivees: "El archivo está desactivado. Para activarlo más tarde: este engranaje y luego Opciones.",
			bulleTitre: "Tu archivo de YouTube",
			autoriser: "Permitir",
			nonMerci: "No, gracias",
			fermer: "Cerrar",
			bulleNouveau: "Nuevo: tu archivo de YouTube",
			panneBlocked: "YouTube cree que esta red está demasiado activa y pide ir más despacio. Inténtalo de nuevo en diez minutos.",
			panneOffline: "No se puede acceder a YouTube. Comprueba tu conexión.",
			panneMissing: "Esta página ya no existe en YouTube, o es privada.",
			panneFormat: "YouTube cambió algo: la extensión ya no sabe leer esta página.",
			panneRetry: "YouTube no respondió. Inténtalo de nuevo en un momento.",
			dejaVue: "ya visto",
			dernieresArchives: "Últimos archivos",
			moins: "Menos archivos",
			plus: "Más archivos",
			pasAdresse: "No es la dirección de un canal o una lista de YouTube.",
			adresseInconnue: "YouTube no conoce esta dirección.",
			detailListe: "lista, {videos}",
			detailListeMaj: "lista, {videos}, actualizada {quand}",
			detailListeVide: "lista sin archivos",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "ninguna lista",
			derniereVideo: "último video {quand}",
			sansRecente: "ningún archivo reciente",
			plusSuivie: "ya no sigues este canal",
			playlistsRediff: "{n} {n|lista|listas} de repeticiones",
			rediffDirects: "repeticiones de sus transmisiones en vivo",
			twitchInconnue: "Ningún canal de Twitch tiene ese nombre.",
			pasSuivieNom: "No sigues a {nom} en Twitch: el archivo se limita a los canales que sigues.",
			scopeVideo: "Video",
			scopePlaylist: "Lista",
			scopeChannel: "Canal",
			scopes: "Dónde buscar",
			placeholderWord: "Una palabra, varias o \"una expresión\"",
			placeholderMeaning: "Un tema, con tus palabras",
			clear: "Borrar",
			optWhole: "Palabra completa",
			optWholeHelp: "Ignora las palabras más largas: «sol» ya no encuentra «soldado».",
			optFuzzy: "Oído tolerante",
			optFuzzyHelp: "Acepta también grafías que suenan casi igual: útil para los nombres propios, que los subtítulos automáticos suelen escribir mal.",
			optTranslate: "Traducir",
			optTranslateHelp: "Busca también la traducción de tus palabras en el idioma del video.",
			optMeaning: "Por significado",
			optMeaningHelp: "Busca un tema aunque no se digan las palabras exactas.",
			near: "Distancia entre las palabras",
			nearSeconds: "menos de {s} s",
			nearAll: "todo el video",
			heardAs: "También oído como",
			refuse: "Dejar de buscar «{word}»",
			alsoSearching: "Expresiones buscadas",
			relatedWords: "Se dice a menudo a la vez",
			addWord: "Buscar también «{word}»",
			meaningNoAi: "La IA de Chrome no está disponible aquí: Repère propone las palabras que suelen decirse en el mismo momento.",
			meaningDownload: "La IA de Chrome debe descargarse una vez (varios GB).",
			meaningBusy: "Buscando expresiones parecidas…",
			download: "Descargar",
			downloading: "Descarga: {percent} %",
			translatedAs: "Traducido al {lang}",
			translateDownload: "Traducir a este idioma ({lang}) requiere una pequeña descarga.",
			translateNone: "Chrome no puede traducir a este idioma ({lang}) en esta computadora.",
			passages: "{n} {n|pasaje|pasajes}",
			inVideos: "en {n} {n|video|videos}",
			noResult: "Ningún pasaje encontrado",
			noResultYet: "Nada por ahora…",
			noResultTips: "Prueba con una sola palabra, otra forma u «Oído tolerante» para un nombre propio.",
			searching: "Buscando…",
			more: "Mostrar {n} {n|pasaje|pasajes} más",
			moreVideos: "Mostrar {n} {n|video|videos} más",
			newTab: "Ctrl + clic: pestaña nueva",
			copyLink: "Copiar la cita y el enlace",
			copied: "Copiado",
			reel: "Escuchar seguido",
			reelStop: "Parar",
			reelNow: "Pasaje {i} de {n}",
			previous: "Pasaje anterior",
			next: "Pasaje siguiente",
			suggestions: "Palabras destacadas",
			suggestionsHint: "Las palabras que más se repiten aquí",
			listing: "Listando los videos… {n}",
			readProgress: "{done} / {total} videos leídos",
			readAll: "{n} {n|video leído|videos leídos}",
			withoutCaptions: "{n} sin subtítulos",
			failedCount: "{n} {n|fallo|fallos}",
			retry: "Reintentar",
			pause: "Pausa",
			resume: "Reanudar",
			readMore: "Leer {n} videos más",
			readingCaptions: "Leyendo los subtítulos…",
			reload: "Volver a leer los subtítulos",
			noCaptions: "Este video no tiene subtítulos",
			noCaptionsHelp: "Repère lee los subtítulos: sin ellos no puede encontrar nada. Un video reciente puede recibirlos más tarde.",
			errorOffline: "No se puede acceder a YouTube. Comprueba la conexión e inténtalo de nuevo.",
			errorBlocked: "YouTube pide ir más despacio. Espera unos minutos y reanuda: nada de lo leído se pierde.",
			errorMissing: "No encontrado o privado: Repère solo lee lo que es público.",
			errorFormat: "YouTube cambió su forma de dar los subtítulos. Hace falta una actualización de la extensión.",
			errorRetry: "YouTube no respondió correctamente. Inténtalo de nuevo."
		},
		fr: {
			archives: "Archives",
			vosArchives: "Vos archives",
			playlists: "Playlists",
			dernieresVideos: "Dernières vidéos",
			favoris: "Chaînes favorites",
			triVisites: "Les plus regardées",
			triAbonnements: "Abonnements d’abord",
			abonne: "Abonné",
			favorisVide: "Pas encore de chaîne favorite",
			favorisVideTexte: "Restez au moins cinq minutes sur la page d’une chaîne que vous suivez : elle viendra ici, la plus regardée en haut. Vos abonnements s’y ajoutent d’eux-mêmes, mais aucun n’est connu pour l’instant.",
			favorisSans: "Aucune archive chez vos chaînes favorites",
			favorisSansTexte: "Ni les chaînes que vous regardez, ni celles de vos abonnements n’ont de rediffusions sur YouTube.",
			toutesVideos: "Toutes les vidéos",
			directs: "Rediffusions des directs",
			chaineYoutube: "Chaîne YouTube",
			trierPar: "Trier par",
			triDate: "Dernière vidéo ajoutée",
			triNom: "Nom du streamer",
			triNombre: "Nombre de vidéos",
			filtrerPar: "Filtrer par",
			toucheEntree: "Entrée",
			chercheChaines: "Recherche des chaînes YouTube\xA0: {fait} sur {n} {n|chaîne suivie|chaînes suivies}…",
			compteChaines: "{n} {n|chaîne suivie|chaînes suivies}, dont {m} avec des archives",
			compteBorne: "{n} {n|chaîne suivie|chaînes suivies} (les plus récentes sur {total}), dont {m} avec des archives",
			vosDernieres: "Vos dernières vidéos",
			dernieresMot: "Dernières vidéos\xA0: {mot}",
			archivesMot: "Archives\xA0: {mot}",
			champArchives: "Playlist, streamer ou mot prononcé",
			chercherDit: "Chercher «\xA0{mot}\xA0» dans ce qui est dit",
			lectureListe: "Lecture de la liste complète de vos chaînes suivies…",
			listeReprend: "liste incomplète, la lecture va reprendre toute seule.",
			listeIncomplete: "liste peut-être incomplète.",
			relireMaintenant: "Relire maintenant",
			relireSuivies: "Relire mes chaînes suivies",
			muettes: "{n} {n|chaîne n’a|chaînes n’ont} pas répondu\xA0: {noms}.",
			videVideos: "Aucune vidéo ne porte ce nom",
			videListes: "Aucune playlist ne porte ce nom",
			videTexte: "Repère peut le chercher dans ce qui est dit, vidéo par vidéo.",
			chercherMot: "Chercher ce mot dans ce qui est dit",
			illisibles: "Les archives ne peuvent pas être lues",
			sansSuivie: "Aucune chaîne suivie n’est encore connue",
			sansSuivieTexte: "Connectez-vous à Twitch et laissez la barre latérale se remplir\xA0: les archives de vos chaînes suivies viendront ici.",
			aucuneArchive: "Aucune archive trouvée",
			aucuneTexte: "Aucune de vos chaînes suivies ne cite de rediffusions YouTube sur sa page Twitch. Vous pouvez en ajouter une dans les options de Cowlor’s Sidebar, partie «\xA0Archives YouTube\xA0».",
			nVideos: "{n} {n|vidéo|vidéos}",
			plusDeVideos: "plus de {n} {n|vidéo|vidéos}",
			nPlaylists: "{n} {n|playlist|playlists}",
			videosVues: "{fait}/{n} {n|vidéo vue|vidéos vues}",
			majLe: "mise à jour {quand}",
			majTete: "Mise à jour {quand}",
			derniereTete: "Dernière vidéo {quand}",
			chaineInconnue: "Cette chaîne Twitch n’existe pas",
			pageTwitch: "Page Twitch de {nom}",
			followers: "{n} followers",
			regarderLive: "Regarder le live",
			voirChaine: "Voir la chaîne",
			navChaine: "Chaîne",
			navAccueil: "Accueil",
			navBio: "Bio",
			navClips: "Clips",
			navVideos: "Vidéos",
			navProgramme: "Programme",
			navChat: "Chat",
			champListe: "Un mot prononcé dans la playlist",
			champChaine: "Un mot prononcé dans ses archives",
			playlistNo: "Playlist {i}",
			chaineNo: "Chaîne {i}",
			attendue: "«\xA0{mot}\xA0» sera cherché dès que la page sera prête…",
			sansVod: "De sa chaîne principale, seules les rediffusions sont affichées.",
			chercherVod: "Chercher sa chaîne de rediffusions",
			listePartie: "Cette playlist n’est plus là",
			autresPlaylists: "Voir les autres playlists",
			toutLire: "Tout lire",
			ratees: "{n} {n|playlist n’a pas pu être lue|playlists n’ont pas pu être lues}.",
			sansArchive: "Cette chaîne YouTube n’a pas encore d’archive",
			sansLongue: "Aucune vidéo de plus de trois minutes.",
			archivesDe: "Archives de {nom}",
			accesTitre: "Les archives YouTube de vos chaînes suivies",
			accesTexte: "Cette page lit youtube.com depuis votre navigateur, sans votre compte et sans serveur. YouTube reçoit les noms des chaînes que vous suivez, pour trouver leurs rediffusions. Votre navigateur vous demande d’abord si vous êtes d’accord.",
			rechargerPage: "Recharger la page",
			autoriserAcces: "Autoriser l’accès à YouTube",
			pasSuivie: "Vous ne suivez pas {nom}",
			videoSansChaine: "Cette vidéo n’est rattachée à aucune chaîne suivie",
			limiteSuivies: "Les archives se limitent aux chaînes que vous suivez sur Twitch. Rien n’est demandé à YouTube pour les autres.",
			voirChaineTwitch: "Voir sa chaîne Twitch",
			pageRatee: "Cette page n’a pas pu s’afficher",
			imprevu: "Quelque chose d’imprévu s’est produit.",
			afficherRepere: "Afficher Repère",
			vue: "Vue",
			toutVu: "Tout vu",
			titreVu: "{titre}, déjà vue",
			titreToutVu: "{titre}, tout vu",
			optionsPour: "Plus d’options pour {titre}",
			videosAvant: "Vidéos précédentes",
			videosApres: "Vidéos suivantes",
			video: "Vidéo",
			lecteur: "Lecteur YouTube",
			nonLue: "YouTube ne lit pas cette vidéo ici.",
			ouvrirLa: "L’ouvrir sur YouTube",
			archiveYT: "Archive YouTube",
			videoYT: "Vidéo YouTube",
			place: "vidéo {i} sur {n}",
			ouvrirYT: "Ouvrir sur YouTube",
			vueRetirer: "Vue\xA0: retirer la coche",
			retirerCoche: "Retirer la coche",
			marquerVue: "Marquer comme vue",
			marquerNonVue: "Marquer comme non vue",
			lienCopie: "Lien copié",
			partager: "Partager",
			plusOptions: "Plus d’options",
			autresVideos: "Autres vidéos",
			memePlaylist: "Dans la même playlist",
			toutAfficher: "Tout afficher",
			copierLien: "Copier le lien",
			maListe: "Ma liste",
			aReprendre: "À reprendre",
			reste: "reste {duree}",
			repriseOter: "Retirer de « À reprendre »",
			plusTard: "À regarder plus tard",
			plusTardDe: "À regarder plus tard : {titre}",
			plusTardOter: "Retirer de « À regarder plus tard »",
			depuisDebut: "Depuis le début",
			titreCommence: "{titre}, regardée à {n} %",
			repriseA: "La lecture reprend à {t}, là où vous en étiez.",
			jai: "J’ai",
			jaiTout: "tout mon temps",
			jaiAide: "Garder seulement les vidéos qui tiennent dans ce temps. D’une vidéo commencée, c’est ce qui reste à voir qui compte.",
			rienTient: "Aucune vidéo ne tient en {duree}",
			surprends: "Surprends-moi",
			surprendsAide: "Lance une archive que vous n’avez jamais vue, au hasard parmi vos chaînes suivies.",
			surpriseRien: "Aucune archive jamais vue n’a été trouvée cette fois. Réessayez : d’autres chaînes seront tirées au sort.",
			surpriseRienEn: "Aucune archive jamais vue de moins de {duree} n’a été trouvée cette fois. Réessayez, ou prenez plus de temps.",
			surpriseAutre: "Une autre",
			momentGarder: "Garder ce moment",
			momentAide: "Garde ce qui vient de se passer, avec une note si vous voulez. À retrouver dans « Ma liste ».",
			momentGarde: "Moment gardé à {t}",
			momentTot: "Commencer plus tôt",
			momentTard: "Commencer plus tard",
			momentNote: "Une note, si vous voulez",
			momentOter: "Retirer ce moment",
			momentsGardes: "Moments gardés",
			vosMots: "Vos mots",
			livesManques: "Vos lives manqués",
			livesManquesTexte: "Ils ont eu lieu en votre absence, et leur archive est en ligne.",
			liveDu: "Live du {jour}",
			manqueOter: "Retirer de cette liste",
			entreGuillemets: "« {mot} »",
			motsRien: "Aucune nouvelle archive ne les prononce pour l’instant. Un badge apparaîtra sur « Archives » dès que ce sera le cas.",
			motsOptions: "Ouvrir les options",
			motPassages: "Tous les passages ({n})",
			motOter: "Retirer cette alerte",
			motDit: "On y prononce « {mot} »",
			nouveau: "Nouveau",
			alertesN: "{n} {n|nouvelle archive dit|nouvelles archives disent} l’un de vos mots",
			archivesAlertes: "Archives, {n} {n|nouvelle archive dit|nouvelles archives disent} l’un de vos mots",
			pausesSauter: "Sauter les pauses",
			pausesAide: "Quand personne ne parle pendant plus d’une demi-minute, la lecture passe à la voix suivante. Ce choix vaut pour toutes les vidéos.",
			pausesCompte: "{n} {n|pause|pauses} à sauter dans cette vidéo, {duree} en tout.",
			pausesAucune: "Aucune longue pause dans cette vidéo.",
			pausesMusique: "Beaucoup de musique ici : rien n’est sauté.",
			pausesMuette: "Pas de sous-titres sur cette vidéo : les pauses ne peuvent pas être repérées.",
			pausesPanne: "Les sous-titres n’ont pas pu être lus.",
			doubleVoir: "Chercher ce moment chez {nom}",
			doubleAide: "Si une archive de {nom} montre la même scène, elle passe à côté de celle-ci, à la même seconde.",
			doubleCherche: "Recherche dans les archives de {nom}…",
			doubleAbsent: "Aucune archive de {nom} ne montre ce moment.",
			doubleMuette: "Sans sous-titres sur cette vidéo, rien ne permet de retrouver le même moment ailleurs.",
			doubleNom: "Deux points de vue",
			doubleSon: "Son de",
			doubleCale: "Les deux vidéos avancent ensemble.",
			doubleDehors: "Ce passage n’est pas dans l’archive de {nom}.",
			doubleRefus: "YouTube ne laisse pas lire la vidéo de {nom} ici.",
			doubleOuvrir: "Ouvrir l’archive de {nom}",
			doubleFermer: "Revenir à une vidéo",
			pausePassee: "Pause de {duree} passée",
			pauseRevenir: "Revenir",
			listeOrdre: "Glissez une carte pour la changer de place, ou passez par son menu « … ».",
			placerTete: "Mettre en premier",
			placerAvant: "Avancer d’une place",
			placerApres: "Reculer d’une place",
			placeListe: "{titre} : {i} sur {n}",
			oterVues: "Retirer les vidéos vues",
			suiteListe: "Ensuite, dans votre liste",
			listeVide: "Votre liste est vide",
			listeVideTexte: "Une vidéo commencée vient ici d’elle-même, et repart où vous l’avez laissée. Pour en mettre une de côté, survolez sa carte et cliquez sur le signet. Les moments que vous gardez pendant une vidéo viennent ici aussi.",
			jeux: "Jeux",
			decouvrir: "Découvrir",
			fondsCompte: "D’après les archives de {n} {n|chaîne|chaînes}.",
			fondsLoin: "Remonter plus loin dans le passé",
			fondsLoinAide: "Lit jusqu’à deux cents vidéos plus anciennes par chaîne",
			jeuCompte: "{n} {n|vidéo|vidéos} · {m} {m|chaîne|chaînes}",
			tousJeux: "Tous les jeux",
			triJeu: "Nom du jeu",
			jeuMuet: "Twitch n’a pas répondu : des jeux peuvent manquer.",
			jeuxRien: "Aucun jeu reconnu",
			jeuxRienTexte: "Un jeu a sa rangée dès que deux vidéos portent son nom dans leur titre.",
			jeuVideos: "Toutes les vidéos de {jeu}",
			ceJour: "Ce jour-là",
			ceJourTexte: "Ce que vos chaînes ont mis en ligne autour du {jour}, les années passées.",
			jourRien: "Rien autour de cette date dans les archives lues.",
			jourPlus: "Voir les années d’avant",
			duos: "Duos",
			duosTexte: "Les vidéos dont le titre nomme une autre de vos chaînes suivies.",
			duosRien: "Aucun titre ne nomme une autre de vos chaînes suivies.",
			duosTous: "Tous",
			duosN: "{n} {n|duo|duos}",
			avec: "avec {noms}",
			pasSaChaine: "Ce n’est pas sa chaîne",
			partenaire: "Partenaire vérifié",
			pasDAutre: "YouTube n’en trouve pas d’autre.",
			aucuneChaine: "YouTube ne trouve aucune chaîne de ce nom.",
			adresseYT: "Adresse YouTube",
			ouCollez: "Ou collez l’adresse de sa chaîne ou d’une playlist",
			ajouter: "Ajouter",
			rechercheYT: "Recherche sur YouTube…",
			choisissez: "Choisissez sa chaîne de rediffusions, ou collez son adresse.",
			sansRediff: "Sur sa page Twitch, {nom} ne cite aucune chaîne YouTube à son nom qui ait une playlist «\xA0VOD\xA0», «\xA0rediff\xA0» ou «\xA0replay\xA0», ou des directs passés. La recherche sur YouTube n’en a pas trouvé non plus.",
			sansLien: "{nom} ne donne pas de lien YouTube sur sa page Twitch, et aucune chaîne trouvée n’y renvoie.",
			chercherYT: "Chercher sur YouTube",
			bonneChaine: "Est-ce la bonne chaîne\xA0?",
			sansAccord: "Rien n’est ajouté sans votre accord.",
			voir: "Voir",
			cestElle: "C’est elle",
			repereNom: "Repère\xA0: chercher un mot prononcé",
			reduire: "Réduire Repère",
			fermerRepere: "Fermer Repère",
			repereDit: "Retrouvez un mot prononcé dans les archives et allez droit au moment où il est dit.",
			videosPage: "{n} {n|vidéo|vidéos} de la page",
			playlistsPage: "{n} {n|playlist|playlists} de la page",
			rienFouiller: "Rien à fouiller",
			rienTexte: "La page n’affiche encore aucune archive, ou YouTube n’a pas répondu.",
			listesCoupees: "{n} {n|playlist n’a pas pu être lue|playlists n’ont pas pu être lues} en entier.",
			videosPlus: "{n} {n|vidéo|vidéos} de plus sur la page.",
			playlistsPlus: "{n} {n|playlist|playlists} de plus sur la page.",
			chercherAussi: "Chercher aussi dedans",
			ecrivez: "Écrivez un mot\xA0: Repère trouve le moment où il est prononcé.",
			bulleTexte: "Retrouvez les rediffusions YouTube des chaînes que vous suivez, sans quitter Twitch. Pour les trouver, les noms de ces chaînes sont envoyés à YouTube. Votre navigateur vous demandera l’accès à youtube.com.",
			coupee: "L’extension vient d’être mise à jour. Rechargez cette page pour continuer.",
			desactivees: "Les archives sont désactivées. Pour les activer plus tard\xA0: cette roue, puis Options.",
			bulleTitre: "Vos archives YouTube",
			autoriser: "Autoriser",
			nonMerci: "Non merci",
			fermer: "Fermer",
			bulleNouveau: "Nouveau\xA0: vos archives YouTube",
			panneBlocked: "YouTube trouve ce réseau trop actif et demande de ralentir. Réessayez dans dix minutes.",
			panneOffline: "YouTube est injoignable. Vérifiez votre connexion.",
			panneMissing: "Cette page n’existe plus sur YouTube, ou elle est privée.",
			panneFormat: "YouTube a changé quelque chose\xA0: l’extension ne sait plus lire cette page.",
			panneRetry: "YouTube n’a pas répondu. Réessayez dans un instant.",
			dejaVue: "déjà vue",
			dernieresArchives: "Les dernières archives",
			moins: "Moins d’archives",
			plus: "Plus d’archives",
			pasAdresse: "Ce n’est pas l’adresse d’une chaîne ou d’une playlist YouTube.",
			adresseInconnue: "YouTube ne connaît pas cette adresse.",
			detailListe: "playlist, {videos}",
			detailListeMaj: "playlist, {videos}, mise à jour {quand}",
			detailListeVide: "playlist sans archive",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "aucune playlist",
			derniereVideo: "dernière vidéo {quand}",
			sansRecente: "aucune archive récente",
			plusSuivie: "vous ne suivez plus cette chaîne",
			playlistsRediff: "{n} {n|playlist|playlists} de rediffusions",
			rediffDirects: "rediffusions de ses directs",
			twitchInconnue: "Aucune chaîne Twitch ne porte ce nom.",
			pasSuivieNom: "Vous ne suivez pas {nom} sur Twitch\xA0: les archives se limitent aux chaînes que vous suivez.",
			scopeVideo: "Vidéo",
			scopePlaylist: "Playlist",
			scopeChannel: "Chaîne",
			scopes: "Où chercher",
			placeholderWord: "Un mot, plusieurs, ou \"une expression\"",
			placeholderMeaning: "Un sujet, avec vos mots",
			clear: "Effacer",
			optWhole: "Mot entier",
			optWholeHelp: "Ignore les mots plus longs\xA0: «\xA0art\xA0» ne trouve plus «\xA0article\xA0».",
			optFuzzy: "Oreille tolérante",
			optFuzzyHelp: "Accepte aussi les graphies qui se prononcent presque pareil\xA0: utile pour les noms propres, souvent mal écrits par les sous-titres automatiques.",
			optTranslate: "Traduire",
			optTranslateHelp: "Cherche aussi la traduction de vos mots dans la langue de la vidéo.",
			optMeaning: "Par sens",
			optMeaningHelp: "Cherche un sujet même si les mots exacts ne sont pas prononcés.",
			near: "Écart entre les mots",
			nearSeconds: "moins de {s} s",
			nearAll: "toute la vidéo",
			heardAs: "Aussi entendu",
			refuse: "Ne plus chercher «\xA0{word}\xA0»",
			alsoSearching: "Expressions cherchées",
			relatedWords: "Souvent dit au même moment",
			addWord: "Chercher aussi «\xA0{word}\xA0»",
			meaningNoAi: "L’IA de Chrome n’est pas disponible ici\xA0: Repère propose les mots souvent dits au même moment.",
			meaningDownload: "L’IA de Chrome doit être téléchargée une fois (plusieurs Go).",
			meaningBusy: "Recherche d’expressions voisines…",
			download: "Télécharger",
			downloading: "Téléchargement\xA0: {percent}\xA0%",
			translatedAs: "Traduit en {lang}",
			translateDownload: "Traduire vers cette langue ({lang}) demande un petit téléchargement.",
			translateNone: "Chrome ne sait pas traduire vers cette langue ({lang}) sur cet ordinateur.",
			passages: "{n} {n|passage|passages}",
			inVideos: "dans {n} {n|vidéo|vidéos}",
			noResult: "Aucun passage trouvé",
			noResultYet: "Rien pour l’instant…",
			noResultTips: "Essayez un seul mot, une autre forme, ou «\xA0Oreille tolérante\xA0» pour un nom propre.",
			searching: "Recherche…",
			more: "Afficher {n} {n|autre passage|autres passages}",
			moreVideos: "Afficher {n} {n|autre vidéo|autres vidéos}",
			newTab: "Ctrl + clic\xA0: nouvel onglet",
			copyLink: "Copier la citation et le lien",
			copied: "Copié",
			reel: "Écouter à la suite",
			reelStop: "Arrêter",
			reelNow: "Passage {i} sur {n}",
			previous: "Passage précédent",
			next: "Passage suivant",
			suggestions: "Mots marquants",
			suggestionsHint: "Les mots qui reviennent le plus ici",
			listing: "Liste des vidéos… {n}",
			readProgress: "{done} / {total} vidéos lues",
			readAll: "{n} {n|vidéo lue|vidéos lues}",
			withoutCaptions: "{n} sans sous-titres",
			failedCount: "{n} {n|échec|échecs}",
			retry: "Réessayer",
			pause: "Pause",
			resume: "Reprendre",
			readMore: "Lire {n} vidéos de plus",
			readingCaptions: "Lecture des sous-titres…",
			reload: "Relire les sous-titres",
			noCaptions: "Cette vidéo n’a pas de sous-titres",
			noCaptionsHelp: "Repère lit les sous-titres\xA0: sans eux, il ne peut rien trouver. Une vidéo récente peut en recevoir plus tard.",
			errorOffline: "YouTube est injoignable. Vérifiez la connexion, puis réessayez.",
			errorBlocked: "YouTube demande de ralentir. Attendez quelques minutes, puis reprenez\xA0: rien de ce qui est lu n’est perdu.",
			errorMissing: "Introuvable, ou privée\xA0: Repère ne lit que ce qui est public.",
			errorFormat: "YouTube a changé sa façon de donner les sous-titres. Une mise à jour de Repère est nécessaire.",
			errorRetry: "YouTube n’a pas répondu correctement. Réessayez."
		},
		it: {
			archives: "Archivio",
			vosArchives: "Il tuo archivio",
			playlists: "Playlist",
			dernieresVideos: "Ultimi video",
			favoris: "Canali preferiti",
			triVisites: "I più visti",
			triAbonnements: "Prima gli abbonamenti",
			abonne: "Abbonato",
			favorisVide: "Ancora nessun canale preferito",
			favorisVideTexte: "Resta almeno cinque minuti sulla pagina di un canale che segui: comparirà qui, con il più visto in alto. I tuoi abbonamenti si aggiungono da soli, ma per ora non ne è noto nessuno.",
			favorisSans: "Nessun archivio nei tuoi canali preferiti",
			favorisSansTexte: "Né i canali che guardi né quelli a cui sei abbonato hanno repliche su YouTube.",
			toutesVideos: "Tutti i video",
			directs: "Repliche delle dirette",
			chaineYoutube: "Canale YouTube",
			trierPar: "Ordina per",
			triDate: "Ultimo video aggiunto",
			triNom: "Nome dello streamer",
			triNombre: "Numero di video",
			filtrerPar: "Filtra per",
			toucheEntree: "Invio",
			chercheChaines: "Ricerca dei canali YouTube: {fait} su {n} {n|canale seguito|canali seguiti}…",
			compteChaines: "{n} {n|canale seguito|canali seguiti}, {m} con un archivio",
			compteBorne: "{n} {n|canale seguito|canali seguiti} (i più recenti su {total}), {m} con un archivio",
			vosDernieres: "I tuoi ultimi video",
			dernieresMot: "Ultimi video: {mot}",
			archivesMot: "Archivio: {mot}",
			champArchives: "Playlist, streamer o parola pronunciata",
			chercherDit: "Cerca “{mot}” in ciò che viene detto",
			lectureListe: "Lettura dell’elenco completo dei tuoi canali seguiti…",
			listeReprend: "elenco incompleto, la lettura riprenderà da sola.",
			listeIncomplete: "elenco forse incompleto.",
			relireMaintenant: "Rileggi ora",
			relireSuivies: "Rileggi i miei canali seguiti",
			muettes: "{n} {n|canale non ha|canali non hanno} risposto: {noms}.",
			videVideos: "Nessun video ha questo nome",
			videListes: "Nessuna playlist ha questo nome",
			videTexte: "Repère può cercarlo in ciò che viene detto, video per video.",
			chercherMot: "Cerca questa parola in ciò che viene detto",
			illisibles: "L’archivio non può essere letto",
			sansSuivie: "Nessun canale seguito è ancora noto",
			sansSuivieTexte: "Accedi a Twitch e lascia che la barra laterale si riempia: l’archivio dei tuoi canali seguiti apparirà qui.",
			aucuneArchive: "Nessun archivio trovato",
			aucuneTexte: "Nessuno dei tuoi canali seguiti cita repliche su YouTube nella sua pagina Twitch. Puoi aggiungerne uno nelle opzioni di Cowlor’s Sidebar, in “Archivio YouTube”.",
			nVideos: "{n} video",
			plusDeVideos: "più di {n} video",
			nPlaylists: "{n} playlist",
			videosVues: "{fait}/{n} video {n|visto|visti}",
			majLe: "aggiornata {quand}",
			majTete: "Aggiornata {quand}",
			derniereTete: "Ultimo video {quand}",
			chaineInconnue: "Questo canale Twitch non esiste",
			pageTwitch: "Pagina Twitch di {nom}",
			followers: "{n} follower",
			regarderLive: "Guarda la diretta",
			voirChaine: "Vedi il canale",
			navChaine: "Canale",
			navAccueil: "Home",
			navBio: "Informazioni",
			navClips: "Clip",
			navVideos: "Video",
			navProgramme: "Programma",
			navChat: "Chat",
			champListe: "Una parola pronunciata nella playlist",
			champChaine: "Una parola pronunciata nel suo archivio",
			playlistNo: "Playlist {i}",
			chaineNo: "Canale {i}",
			attendue: "“{mot}” verrà cercato appena la pagina sarà pronta…",
			sansVod: "Del canale principale sono mostrate solo le repliche.",
			chercherVod: "Cerca il suo canale di repliche",
			listePartie: "Questa playlist non c’è più",
			autresPlaylists: "Vedi le altre playlist",
			toutLire: "Riproduci tutto",
			ratees: "{n} playlist non {n|è stata letta|sono state lette}.",
			sansArchive: "Questo canale YouTube non ha ancora un archivio",
			sansLongue: "Nessun video supera i tre minuti.",
			archivesDe: "Archivio di {nom}",
			accesTitre: "L’archivio YouTube dei tuoi canali seguiti",
			accesTexte: "Questa pagina legge youtube.com dal tuo browser, senza il tuo account e senza server. YouTube riceve i nomi dei canali che segui, per trovarne le repliche. Il tuo browser ti chiede prima il permesso.",
			rechargerPage: "Ricarica la pagina",
			autoriserAcces: "Consenti l’accesso a YouTube",
			pasSuivie: "Non segui {nom}",
			videoSansChaine: "Questo video non è collegato a nessun canale che segui",
			limiteSuivies: "L’archivio si limita ai canali che segui su Twitch. Per gli altri non viene chiesto nulla a YouTube.",
			voirChaineTwitch: "Vedi il suo canale Twitch",
			pageRatee: "Impossibile mostrare questa pagina",
			imprevu: "È successo qualcosa di imprevisto.",
			afficherRepere: "Mostra Repère",
			vue: "Visto",
			toutVu: "Tutto visto",
			titreVu: "{titre}, già visto",
			titreToutVu: "{titre}, tutto visto",
			optionsPour: "Altre opzioni per {titre}",
			videosAvant: "Video precedenti",
			videosApres: "Video successivi",
			video: "Video",
			lecteur: "Lettore YouTube",
			nonLue: "YouTube non riproduce questo video qui.",
			ouvrirLa: "Aprilo su YouTube",
			archiveYT: "Archivio YouTube",
			videoYT: "Video YouTube",
			place: "video {i} di {n}",
			ouvrirYT: "Apri su YouTube",
			vueRetirer: "Visto: togli il segno di spunta",
			retirerCoche: "Togli il segno di spunta",
			marquerVue: "Segna come visto",
			marquerNonVue: "Segna come non visto",
			lienCopie: "Link copiato",
			partager: "Condividi",
			plusOptions: "Altre opzioni",
			autresVideos: "Altri video",
			memePlaylist: "Nella stessa playlist",
			toutAfficher: "Mostra tutto",
			copierLien: "Copia il link",
			maListe: "La mia lista",
			aReprendre: "Continua a guardare",
			reste: "restano {duree}",
			repriseOter: "Rimuovi da “Continua a guardare”",
			plusTard: "Guarda più tardi",
			plusTardDe: "Guarda più tardi: {titre}",
			plusTardOter: "Rimuovi da “Guarda più tardi”",
			depuisDebut: "Dall’inizio",
			titreCommence: "{titre}, visto al {n}%",
			repriseA: "La riproduzione riprende da {t}, da dove avevi interrotto.",
			jai: "Ho",
			jaiTout: "tutto il tempo",
			jaiAide: "Mostra solo i video che stanno in questo tempo. Di un video iniziato conta quel che resta da vedere.",
			rienTient: "Nessun video sta in {duree}",
			surprends: "Sorprendimi",
			surprendsAide: "Avvia una replica che non hai mai visto, a caso tra i canali che segui.",
			surpriseRien: "Questa volta non è stata trovata nessuna replica mai vista. Riprova: usciranno altri canali.",
			surpriseRienEn: "Questa volta non è stata trovata nessuna replica mai vista sotto {duree}. Riprova, o scegli più tempo.",
			surpriseAutre: "Un’altra",
			momentGarder: "Salva questo momento",
			momentAide: "Salva quello che è appena successo, con una nota se vuoi. Lo ritrovi in “La mia lista”.",
			momentGarde: "Momento salvato a {t}",
			momentTot: "Inizia prima",
			momentTard: "Inizia dopo",
			momentNote: "Una nota, se vuoi",
			momentOter: "Rimuovi questo momento",
			momentsGardes: "Momenti salvati",
			vosMots: "Le tue parole",
			livesManques: "Live che hai perso",
			livesManquesTexte: "Si sono svolte in tua assenza, e il loro archivio è online.",
			liveDu: "Live del {jour}",
			manqueOter: "Rimuovi da questo elenco",
			entreGuillemets: "«{mot}»",
			motsRien: "Per ora nessun nuovo archivio le pronuncia. Quando succederà, apparirà un badge su «Archivio».",
			motsOptions: "Apri le opzioni",
			motPassages: "Tutti i passaggi ({n})",
			motOter: "Rimuovi questo avviso",
			motDit: "Vi si pronuncia «{mot}»",
			nouveau: "Nuovo",
			alertesN: "{n} {n|nuovo archivio dice|nuovi archivi dicono} una delle tue parole",
			archivesAlertes: "Archivio, {n} {n|nuovo archivio dice|nuovi archivi dicono} una delle tue parole",
			pausesSauter: "Salta le pause",
			pausesAide: "Quando nessuno parla per più di mezzo minuto, la riproduzione passa alla voce successiva. Vale per tutti i video.",
			pausesCompte: "{n} {n|pausa|pause} da saltare in questo video, {duree} in tutto.",
			pausesAucune: "Nessuna pausa lunga in questo video.",
			pausesMusique: "Qui c’è molta musica: non si salta nulla.",
			pausesMuette: "Questo video non ha sottotitoli: impossibile trovare le pause.",
			pausesPanne: "Impossibile leggere i sottotitoli.",
			doubleVoir: "Cerca questo momento da {nom}",
			doubleAide: "Se un archivio di {nom} mostra la stessa scena, viene riprodotto accanto a questo, allo stesso secondo.",
			doubleCherche: "Ricerca negli archivi di {nom}…",
			doubleAbsent: "Nessun archivio di {nom} mostra questo momento.",
			doubleMuette: "Senza sottotitoli in questo video, non si può ritrovare lo stesso momento altrove.",
			doubleNom: "Due punti di vista",
			doubleSon: "Audio di",
			doubleCale: "I due video avanzano insieme.",
			doubleDehors: "Questa parte non c’è nell’archivio di {nom}.",
			doubleRefus: "YouTube non permette di riprodurre qui il video di {nom}.",
			doubleOuvrir: "Apri l’archivio di {nom}",
			doubleFermer: "Torna a un solo video",
			pausePassee: "Pausa saltata: {duree}",
			pauseRevenir: "Torna indietro",
			listeOrdre: "Trascina una scheda per spostarla, o usa il suo menu “…”.",
			placerTete: "Metti per primo",
			placerAvant: "Avanti di un posto",
			placerApres: "Indietro di un posto",
			placeListe: "{titre}: {i} di {n}",
			oterVues: "Rimuovi i video già visti",
			suiteListe: "A seguire, nella tua lista",
			listeVide: "La tua lista è vuota",
			listeVideTexte: "Un video iniziato arriva qui da solo e riparte da dove l’hai lasciato. Per metterne uno da parte, passa il mouse sulla sua scheda e fai clic sul segnalibro. Anche i momenti che salvi durante un video arrivano qui.",
			jeux: "Giochi",
			decouvrir: "Scopri",
			fondsCompte: "Dagli archivi di {n} {n|canale|canali}.",
			fondsLoin: "Vai più indietro nel tempo",
			fondsLoinAide: "Legge fino a duecento video meno recenti per canale",
			jeuCompte: "{n} video · {m} {m|canale|canali}",
			tousJeux: "Tutti i giochi",
			triJeu: "Nome del gioco",
			jeuMuet: "Twitch non ha risposto: alcuni giochi potrebbero mancare.",
			jeuxRien: "Nessun gioco riconosciuto",
			jeuxRienTexte: "Un gioco ha la sua fila non appena due video ne riportano il nome nel titolo.",
			jeuVideos: "Tutti i video di {jeu}",
			ceJour: "Accadde oggi",
			ceJourTexte: "Quello che i tuoi canali hanno pubblicato intorno al {jour} negli anni passati.",
			jourRien: "Niente intorno a questa data negli archivi letti.",
			jourPlus: "Vedi gli anni precedenti",
			duos: "Duo",
			duosTexte: "I video il cui titolo cita un altro canale che segui.",
			duosRien: "Nessun titolo cita un altro canale che segui.",
			duosTous: "Tutti",
			duosN: "{n} {n|duo|duo}",
			avec: "con {noms}",
			pasSaChaine: "Non è il suo canale",
			partenaire: "Partner verificato",
			pasDAutre: "YouTube non ne trova altri.",
			aucuneChaine: "YouTube non trova nessun canale con questo nome.",
			adresseYT: "Indirizzo YouTube",
			ouCollez: "Oppure incolla l’indirizzo del suo canale o di una playlist",
			ajouter: "Aggiungi",
			rechercheYT: "Ricerca su YouTube…",
			choisissez: "Scegli il suo canale di repliche o incolla il suo indirizzo.",
			sansRediff: "Nella sua pagina Twitch, {nom} non cita nessun canale YouTube a suo nome con una playlist “VOD”, “rediff” o “replay”, o con dirette passate. Neanche la ricerca su YouTube ne ha trovato uno.",
			sansLien: "{nom} non indica nessun link YouTube nella sua pagina Twitch, e nessun canale trovato vi rimanda.",
			chercherYT: "Cerca su YouTube",
			bonneChaine: "È il canale giusto?",
			sansAccord: "Nulla viene aggiunto senza il tuo consenso.",
			voir: "Vedi",
			cestElle: "È questo",
			repereNom: "Repère: cerca una parola pronunciata",
			reduire: "Riduci Repère",
			fermerRepere: "Chiudi Repère",
			repereDit: "Trova una parola pronunciata nell’archivio e vai dritto al momento in cui viene detta.",
			videosPage: "{n} video della pagina",
			playlistsPage: "{n} playlist della pagina",
			rienFouiller: "Niente in cui cercare",
			rienTexte: "La pagina non mostra ancora nessun archivio, oppure YouTube non ha risposto.",
			listesCoupees: "{n} playlist non {n|è stata letta|sono state lette} per intero.",
			videosPlus: "Altri {n} video nella pagina.",
			playlistsPlus: "Altre {n} playlist nella pagina.",
			chercherAussi: "Cerca anche lì",
			ecrivez: "Scrivi una parola: Repère trova il momento in cui viene pronunciata.",
			bulleTexte: "Ritrova le repliche YouTube dei canali che segui, senza lasciare Twitch. Per trovarle, i nomi di questi canali vengono inviati a YouTube. Il tuo browser ti chiederà l’accesso a youtube.com.",
			coupee: "L’estensione è appena stata aggiornata. Ricarica questa pagina per continuare.",
			desactivees: "L’archivio è disattivato. Per attivarlo più tardi: questa rotella, poi Opzioni.",
			bulleTitre: "Il tuo archivio YouTube",
			autoriser: "Consenti",
			nonMerci: "No, grazie",
			fermer: "Chiudi",
			bulleNouveau: "Novità: il tuo archivio YouTube",
			panneBlocked: "YouTube trova questa rete troppo attiva e chiede di rallentare. Riprova tra dieci minuti.",
			panneOffline: "YouTube non è raggiungibile. Controlla la connessione.",
			panneMissing: "Questa pagina non esiste più su YouTube, oppure è privata.",
			panneFormat: "YouTube ha cambiato qualcosa: l’estensione non sa più leggere questa pagina.",
			panneRetry: "YouTube non ha risposto. Riprova tra un momento.",
			dejaVue: "già visto",
			dernieresArchives: "Ultimi archivi",
			moins: "Meno archivi",
			plus: "Più archivi",
			pasAdresse: "Non è l’indirizzo di un canale o di una playlist YouTube.",
			adresseInconnue: "YouTube non conosce questo indirizzo.",
			detailListe: "playlist, {videos}",
			detailListeMaj: "playlist, {videos}, aggiornata {quand}",
			detailListeVide: "playlist senza archivi",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "nessuna playlist",
			derniereVideo: "ultimo video {quand}",
			sansRecente: "nessun archivio recente",
			plusSuivie: "non segui più questo canale",
			playlistsRediff: "{n} playlist di repliche",
			rediffDirects: "repliche delle sue dirette",
			twitchInconnue: "Nessun canale Twitch ha questo nome.",
			pasSuivieNom: "Non segui {nom} su Twitch: l’archivio si limita ai canali che segui.",
			scopeVideo: "Video",
			scopePlaylist: "Playlist",
			scopeChannel: "Canale",
			scopes: "Dove cercare",
			placeholderWord: "Una parola, più parole o \"un’espressione\"",
			placeholderMeaning: "Un argomento, con parole tue",
			clear: "Cancella",
			optWhole: "Parola intera",
			optWholeHelp: "Ignora le parole più lunghe: “arte” non trova più “arteria”.",
			optFuzzy: "Orecchio tollerante",
			optFuzzyHelp: "Accetta anche grafie che suonano quasi uguali: utile per i nomi propri, spesso scritti male dai sottotitoli automatici.",
			optTranslate: "Traduci",
			optTranslateHelp: "Cerca anche la traduzione delle tue parole nella lingua del video.",
			optMeaning: "Per significato",
			optMeaningHelp: "Cerca un argomento anche se le parole esatte non vengono pronunciate.",
			near: "Distanza tra le parole",
			nearSeconds: "meno di {s} s",
			nearAll: "tutto il video",
			heardAs: "Sentito anche come",
			refuse: "Non cercare più “{word}”",
			alsoSearching: "Espressioni cercate",
			relatedWords: "Dette spesso nello stesso momento",
			addWord: "Cerca anche “{word}”",
			meaningNoAi: "L’IA di Chrome non è disponibile qui: Repère propone le parole dette spesso nello stesso momento.",
			meaningDownload: "L’IA di Chrome va scaricata una volta (diversi GB).",
			meaningBusy: "Ricerca di espressioni simili…",
			download: "Scarica",
			downloading: "Download: {percent}%",
			translatedAs: "Tradotto in {lang}",
			translateDownload: "Tradurre in questa lingua ({lang}) richiede un piccolo download.",
			translateNone: "Chrome non sa tradurre in questa lingua ({lang}) su questo computer.",
			passages: "{n} {n|passaggio|passaggi}",
			inVideos: "in {n} video",
			noResult: "Nessun passaggio trovato",
			noResultYet: "Ancora niente…",
			noResultTips: "Prova una sola parola, un’altra forma o “Orecchio tollerante” per un nome proprio.",
			searching: "Ricerca…",
			more: "Mostra {n} {n|altro passaggio|altri passaggi}",
			moreVideos: "Mostra {n} {n|altro|altri} video",
			newTab: "Ctrl + clic: nuova scheda",
			copyLink: "Copia la citazione e il link",
			copied: "Copiato",
			reel: "Ascolta di seguito",
			reelStop: "Ferma",
			reelNow: "Passaggio {i} di {n}",
			previous: "Passaggio precedente",
			next: "Passaggio successivo",
			suggestions: "Parole ricorrenti",
			suggestionsHint: "Le parole che tornano più spesso qui",
			listing: "Elenco dei video… {n}",
			readProgress: "{done} / {total} video letti",
			readAll: "{n} video {n|letto|letti}",
			withoutCaptions: "{n} senza sottotitoli",
			failedCount: "{n} non {n|riuscito|riusciti}",
			retry: "Riprova",
			pause: "Pausa",
			resume: "Riprendi",
			readMore: "Leggi altri {n} video",
			readingCaptions: "Lettura dei sottotitoli…",
			reload: "Rileggi i sottotitoli",
			noCaptions: "Questo video non ha sottotitoli",
			noCaptionsHelp: "Repère legge i sottotitoli: senza, non può trovare nulla. Un video recente può riceverli più tardi.",
			errorOffline: "YouTube non è raggiungibile. Controlla la connessione e riprova.",
			errorBlocked: "YouTube chiede di rallentare. Aspetta qualche minuto, poi riprendi: nulla di ciò che è stato letto va perso.",
			errorMissing: "Introvabile o privato: Repère legge solo ciò che è pubblico.",
			errorFormat: "YouTube ha cambiato il modo di fornire i sottotitoli. Serve un aggiornamento dell’estensione.",
			errorRetry: "YouTube non ha risposto correttamente. Riprova."
		},
		ja: {
			archives: "アーカイブ",
			vosArchives: "あなたのアーカイブ",
			playlists: "再生リスト",
			dernieresVideos: "最新の動画",
			favoris: "お気に入りチャンネル",
			triVisites: "よく見る順",
			triAbonnements: "サブスク優先",
			abonne: "サブスク中",
			favorisVide: "お気に入りチャンネルはまだありません",
			favorisVideTexte: "フォロー中のチャンネルのページに5分以上いると、ここに表示されます。よく見るチャンネルほど上に並びます。サブスク中のチャンネルも自動で加わりますが、まだ見つかっていません。",
			favorisSans: "お気に入りチャンネルにアーカイブがありません",
			favorisSansTexte: "よく見るチャンネルにもサブスク中のチャンネルにも、YouTube の過去配信がありません。",
			toutesVideos: "すべての動画",
			directs: "過去のライブ配信",
			chaineYoutube: "YouTube チャンネル",
			trierPar: "並べ替え",
			triDate: "最後に追加された動画",
			triNom: "配信者名",
			triNombre: "動画の本数",
			filtrerPar: "絞り込み",
			toucheEntree: "Enter",
			chercheChaines: "YouTube チャンネルを検索中：フォロー中 {n} チャンネルのうち {fait}…",
			compteChaines: "フォロー中 {n} チャンネル、うちアーカイブあり {m}",
			compteBorne: "フォロー中 {n} チャンネル（全 {total} のうち最近のもの）、うちアーカイブあり {m}",
			vosDernieres: "あなたの最新動画",
			dernieresMot: "最新の動画：{mot}",
			archivesMot: "アーカイブ：{mot}",
			champArchives: "再生リスト、配信者、または話された言葉",
			chercherDit: "「{mot}」を話の内容から検索",
			lectureListe: "フォロー中のチャンネルの全リストを読み込み中…",
			listeReprend: "リストは不完全です。読み込みは自動で再開します。",
			listeIncomplete: "リストは不完全な可能性があります。",
			relireMaintenant: "今すぐ読み直す",
			relireSuivies: "フォロー中のチャンネルを読み直す",
			muettes: "{n} チャンネルから応答がありませんでした：{noms}。",
			videVideos: "この名前の動画はありません",
			videListes: "この名前の再生リストはありません",
			videTexte: "Repère なら、話の内容から動画ごとに探せます。",
			chercherMot: "この言葉を話の内容から検索",
			illisibles: "アーカイブを読み込めません",
			sansSuivie: "フォロー中のチャンネルがまだわかりません",
			sansSuivieTexte: "Twitch にログインして、サイドバーが埋まるのをお待ちください。フォロー中チャンネルのアーカイブがここに表示されます。",
			aucuneArchive: "アーカイブが見つかりません",
			aucuneTexte: "フォロー中のチャンネルで、Twitch ページに YouTube のアーカイブを載せているものはありません。Cowlor’s Sidebar のオプションの「YouTube アーカイブ」で追加できます。",
			nVideos: "{n} 本の動画",
			plusDeVideos: "{n} 本以上の動画",
			nPlaylists: "{n} 件の再生リスト",
			videosVues: "{fait}/{n} 本視聴済み",
			majLe: "{quand}に更新",
			majTete: "{quand}に更新",
			derniereTete: "最新の動画：{quand}",
			chaineInconnue: "この Twitch チャンネルは存在しません",
			pageTwitch: "{nom} の Twitch ページ",
			followers: "フォロワー {n} 人",
			regarderLive: "ライブを見る",
			voirChaine: "チャンネルを見る",
			navChaine: "チャンネル",
			navAccueil: "ホーム",
			navBio: "概要",
			navClips: "クリップ",
			navVideos: "動画",
			navProgramme: "スケジュール",
			navChat: "チャット",
			champListe: "再生リスト内で話された言葉",
			champChaine: "このアーカイブで話された言葉",
			playlistNo: "再生リスト {i}",
			chaineNo: "チャンネル {i}",
			attendue: "ページの準備ができしだい「{mot}」を検索します…",
			sansVod: "メインチャンネルからは、ライブのアーカイブだけを表示しています。",
			chercherVod: "アーカイブ用チャンネルを探す",
			listePartie: "この再生リストはなくなりました",
			autresPlaylists: "ほかの再生リストを見る",
			toutLire: "すべて再生",
			ratees: "{n} 件の再生リストを読み込めませんでした。",
			sansArchive: "この YouTube チャンネルにはまだアーカイブがありません",
			sansLongue: "3 分を超える動画がありません。",
			archivesDe: "{nom} のアーカイブ",
			accesTitre: "フォロー中チャンネルの YouTube アーカイブ",
			accesTexte: "このページは、あなたのブラウザーから youtube.com を読み込みます。アカウントもサーバーも使いません。アーカイブを探すために、フォロー中のチャンネルの名前が YouTube に送信されます。最初にブラウザーが許可を求めます。",
			rechargerPage: "ページを再読み込み",
			autoriserAcces: "YouTube へのアクセスを許可",
			pasSuivie: "{nom} をフォローしていません",
			videoSansChaine: "この動画はフォロー中のどのチャンネルのものでもありません",
			limiteSuivies: "アーカイブは Twitch でフォロー中のチャンネルに限られます。それ以外について YouTube に問い合わせることはありません。",
			voirChaineTwitch: "Twitch チャンネルを見る",
			pageRatee: "このページを表示できませんでした",
			imprevu: "予期しない問題が発生しました。",
			afficherRepere: "Repère を表示",
			vue: "視聴済み",
			toutVu: "すべて視聴済み",
			titreVu: "{titre}、視聴済み",
			titreToutVu: "{titre}、すべて視聴済み",
			optionsPour: "{titre} のその他のオプション",
			videosAvant: "前の動画",
			videosApres: "次の動画",
			video: "動画",
			lecteur: "YouTube プレーヤー",
			nonLue: "YouTube はこの動画をここでは再生できません。",
			ouvrirLa: "YouTube で開く",
			archiveYT: "YouTube アーカイブ",
			videoYT: "YouTube 動画",
			place: "動画 {i} / {n}",
			ouvrirYT: "YouTube で開く",
			vueRetirer: "視聴済み：チェックを外す",
			retirerCoche: "チェックを外す",
			marquerVue: "視聴済みにする",
			marquerNonVue: "未視聴にする",
			lienCopie: "リンクをコピーしました",
			partager: "共有",
			plusOptions: "その他のオプション",
			autresVideos: "ほかの動画",
			memePlaylist: "同じ再生リスト内",
			toutAfficher: "すべて表示",
			copierLien: "リンクをコピー",
			maListe: "マイリスト",
			aReprendre: "続きを見る",
			reste: "残り {duree}",
			repriseOter: "「続きを見る」から削除",
			plusTard: "後で見る",
			plusTardDe: "後で見る：{titre}",
			plusTardOter: "「後で見る」から削除",
			depuisDebut: "最初から",
			titreCommence: "{titre}、{n}% 視聴済み",
			repriseA: "前回の続き {t} から再生します。",
			jai: "使える時間",
			jaiTout: "いくらでも",
			jaiAide: "この時間に収まる動画だけを表示します。途中まで見た動画は、残り時間で判断します。",
			rienTient: "{duree}に収まる動画はありません",
			surprends: "おまかせ再生",
			surprendsAide: "フォロー中のチャンネルから、まだ見ていないアーカイブをランダムに再生します。",
			surpriseRien: "今回は未視聴のアーカイブが見つかりませんでした。もう一度試すと、別のチャンネルが選ばれます。",
			surpriseRienEn: "今回は{duree}以内の未視聴アーカイブが見つかりませんでした。もう一度試すか、時間を増やしてください。",
			surpriseAutre: "別の動画",
			momentGarder: "この場面を保存",
			momentAide: "今の場面を保存します。メモも付けられます。「マイリスト」からいつでも見られます。",
			momentGarde: "{t} の場面を保存しました",
			momentTot: "開始を早める",
			momentTard: "開始を遅らせる",
			momentNote: "メモ（任意）",
			momentOter: "この場面を削除",
			momentsGardes: "保存した場面",
			vosMots: "あなたの言葉",
			livesManques: "見逃した配信",
			livesManquesTexte: "あなたの不在中に行われた配信のアーカイブが公開されました。",
			liveDu: "{jour}の配信",
			manqueOter: "このリストから削除",
			entreGuillemets: "「{mot}」",
			motsRien: "今のところ、新しいアーカイブでは話されていません。話されると「アーカイブ」にバッジが付きます。",
			motsOptions: "オプションを開く",
			motPassages: "すべての該当箇所（{n}）",
			motOter: "この通知を削除",
			motDit: "「{mot}」と話されています",
			nouveau: "新着",
			alertesN: "新しいアーカイブ {n} 本であなたの言葉が話されています",
			archivesAlertes: "アーカイブ、新しいアーカイブ {n} 本であなたの言葉が話されています",
			pausesSauter: "無言の時間をスキップ",
			pausesAide: "30 秒以上だれも話していないとき、次の声まで進みます。すべての動画に適用されます。",
			pausesCompte: "この動画でスキップする部分：{n} か所、合計 {duree}。",
			pausesAucune: "この動画には、長い無言の時間はありません。",
			pausesMusique: "音楽の多い動画のため、スキップしません。",
			pausesMuette: "この動画には字幕がないため、無言の時間を見つけられません。",
			pausesPanne: "字幕を読み込めませんでした。",
			doubleVoir: "{nom} 側の同じ場面を探す",
			doubleAide: "{nom} のアーカイブに同じ場面があれば、この動画の横で、秒単位で合わせて再生します。",
			doubleCherche: "{nom} のアーカイブを探しています…",
			doubleAbsent: "この場面が映っている {nom} のアーカイブはありません。",
			doubleMuette: "この動画には字幕がないため、ほかの動画で同じ場面を探せません。",
			doubleNom: "2 つの視点",
			doubleSon: "音声",
			doubleCale: "2 つの動画は同時に進みます。",
			doubleDehors: "この部分は {nom} のアーカイブにありません。",
			doubleRefus: "YouTube の制限により、{nom} の動画はここでは再生できません。",
			doubleOuvrir: "{nom} のアーカイブを開く",
			doubleFermer: "1 つの動画に戻る",
			pausePassee: "{duree} スキップしました",
			pauseRevenir: "戻る",
			listeOrdre: "カードをドラッグするか、「…」メニューで並べ替えられます。",
			placerTete: "先頭へ移動",
			placerAvant: "1つ前へ",
			placerApres: "1つ後ろへ",
			placeListe: "{titre}：{n} 件中 {i} 番目",
			oterVues: "視聴済みの動画を削除",
			suiteListe: "マイリストの次の動画",
			listeVide: "マイリストは空です",
			listeVideTexte: "途中まで見た動画は自動でここに入り、続きから再生されます。動画を取っておくには、カードにカーソルを合わせてしおりをクリックします。動画の途中で保存した場面もここに入ります。",
			jeux: "ゲーム",
			decouvrir: "見つける",
			fondsCompte: "{n} チャンネルのアーカイブをもとにしています。",
			fondsLoin: "さらに過去へさかのぼる",
			fondsLoinAide: "1チャンネルにつき最大200本の古い動画を読み込みます",
			jeuCompte: "{n} 本の動画 · {m} チャンネル",
			tousJeux: "すべてのゲーム",
			triJeu: "ゲーム名",
			jeuMuet: "Twitch から応答がありませんでした。一部のゲームが表示されない場合があります。",
			jeuxRien: "認識できたゲームはありません",
			jeuxRienTexte: "タイトルにゲーム名が入った動画が2本あると、そのゲームの列ができます。",
			jeuVideos: "{jeu} の動画をすべて見る",
			ceJour: "過去のこの日",
			ceJourTexte: "過去の年の {jour} 前後に、フォロー中のチャンネルが公開した動画です。",
			jourRien: "読み込んだアーカイブには、この日付の前後の動画がありません。",
			jourPlus: "さらに前の年を見る",
			duos: "コラボ",
			duosTexte: "フォロー中の別のチャンネル名がタイトルに入っている動画です。",
			duosRien: "フォロー中の別のチャンネル名が入ったタイトルはありません。",
			duosTous: "すべて",
			duosN: "{n} 組",
			avec: "{noms} と共演",
			pasSaChaine: "このチャンネルではない",
			partenaire: "認証済みパートナー",
			pasDAutre: "YouTube でほかに見つかりません。",
			aucuneChaine: "この名前のチャンネルは YouTube で見つかりません。",
			adresseYT: "YouTube のアドレス",
			ouCollez: "または、チャンネルか再生リストのアドレスを貼り付け",
			ajouter: "追加",
			rechercheYT: "YouTube で検索中…",
			choisissez: "アーカイブ用チャンネルを選ぶか、アドレスを貼り付けてください。",
			sansRediff: "{nom} の Twitch ページには、「VOD」「rediff」「replay」の再生リストや過去のライブ配信がある本人の YouTube チャンネルが載っていません。YouTube での検索でも見つかりませんでした。",
			sansLien: "{nom} は Twitch ページに YouTube のリンクを載せておらず、そこへリンクしているチャンネルも見つかりません。",
			chercherYT: "YouTube で検索",
			bonneChaine: "このチャンネルで合っていますか？",
			sansAccord: "あなたの同意なしに追加されることはありません。",
			voir: "見る",
			cestElle: "これです",
			repereNom: "Repère：話された言葉を検索",
			reduire: "Repère をたたむ",
			fermerRepere: "Repère を閉じる",
			repereDit: "アーカイブで話された言葉を見つけて、その瞬間へ直接移動します。",
			videosPage: "このページの動画 {n} 本",
			playlistsPage: "このページの再生リスト {n} 件",
			rienFouiller: "検索する対象がありません",
			rienTexte: "このページにまだアーカイブが表示されていないか、YouTube から応答がありませんでした。",
			listesCoupees: "{n} 件の再生リストを最後まで読み込めませんでした。",
			videosPlus: "このページにはさらに {n} 本の動画があります。",
			playlistsPlus: "このページにはさらに {n} 件の再生リストがあります。",
			chercherAussi: "これらも検索する",
			ecrivez: "言葉を入力すると、Repère がそれが話された瞬間を見つけます。",
			bulleTexte: "フォロー中チャンネルの YouTube アーカイブを、Twitch を離れずに見られます。アーカイブを探すために、これらのチャンネルの名前が YouTube に送信されます。ブラウザーが youtube.com へのアクセスを確認します。",
			coupee: "拡張機能が更新されました。続けるにはこのページを再読み込みしてください。",
			desactivees: "アーカイブはオフです。あとでオンにするには、この歯車から「オプション」を開いてください。",
			bulleTitre: "あなたの YouTube アーカイブ",
			autoriser: "許可",
			nonMerci: "今はしない",
			fermer: "閉じる",
			bulleNouveau: "新機能：あなたの YouTube アーカイブ",
			panneBlocked: "YouTube がこのネットワークのアクセスが多すぎると判断し、間隔を空けるよう求めています。10 分後にもう一度お試しください。",
			panneOffline: "YouTube に接続できません。接続を確認してください。",
			panneMissing: "このページは YouTube にもう存在しないか、非公開です。",
			panneFormat: "YouTube の仕様が変わったため、拡張機能はこのページを読み取れません。",
			panneRetry: "YouTube から応答がありませんでした。しばらくしてからもう一度お試しください。",
			dejaVue: "視聴済み",
			dernieresArchives: "最新のアーカイブ",
			moins: "アーカイブを減らす",
			plus: "アーカイブを増やす",
			pasAdresse: "YouTube のチャンネルまたは再生リストのアドレスではありません。",
			adresseInconnue: "YouTube にこのアドレスは見つかりません。",
			detailListe: "再生リスト、{videos}",
			detailListeMaj: "再生リスト、{videos}、{quand}に更新",
			detailListeVide: "アーカイブのない再生リスト",
			detailChaine: "{listes}、{derniere}",
			aucunePlaylist: "再生リストなし",
			derniereVideo: "最新の動画：{quand}",
			sansRecente: "最近のアーカイブなし",
			plusSuivie: "このチャンネルのフォローは解除されています",
			playlistsRediff: "アーカイブの再生リスト {n} 件",
			rediffDirects: "過去のライブ配信",
			twitchInconnue: "この名前の Twitch チャンネルはありません。",
			pasSuivieNom: "Twitch で {nom} をフォローしていません。アーカイブはフォロー中のチャンネルに限られます。",
			scopeVideo: "動画",
			scopePlaylist: "再生リスト",
			scopeChannel: "チャンネル",
			scopes: "検索する場所",
			placeholderWord: "1 語、複数の語、または「フレーズ」",
			placeholderMeaning: "話題を自分の言葉で",
			clear: "消去",
			optWhole: "単語全体",
			optWholeHelp: "より長い単語は除外します。「cat」で「category」は見つからなくなります。",
			optFuzzy: "あいまいに聞き取る",
			optFuzzyHelp: "ほぼ同じに聞こえる表記も受け入れます。自動字幕が間違えやすい固有名詞に便利です。",
			optTranslate: "翻訳",
			optTranslateHelp: "動画の言語に翻訳した言葉でも検索します。",
			optMeaning: "意味で検索",
			optMeaningHelp: "その言葉が正確に話されていなくても、話題を探します。",
			near: "語と語の間隔",
			nearSeconds: "{s} 秒未満",
			nearAll: "動画全体",
			heardAs: "こう聞こえている場合も",
			refuse: "「{word}」の検索をやめる",
			alsoSearching: "検索中の表現",
			relatedWords: "同じ瞬間によく話される言葉",
			addWord: "「{word}」も検索",
			meaningNoAi: "ここでは Chrome の AI を使えません。代わりに、同じ瞬間によく話される言葉を Repère が提案します。",
			meaningDownload: "Chrome の AI は一度ダウンロードが必要です（数 GB）。",
			meaningBusy: "近い表現を探しています…",
			download: "ダウンロード",
			downloading: "ダウンロード：{percent}%",
			translatedAs: "{lang}に翻訳",
			translateDownload: "この言語（{lang}）への翻訳には、小さなダウンロードが必要です。",
			translateNone: "このパソコンの Chrome は、この言語（{lang}）に翻訳できません。",
			passages: "{n} か所",
			inVideos: "{n} 本の動画",
			noResult: "見つかりませんでした",
			noResultYet: "まだ見つかりません…",
			noResultTips: "1 語だけにするか、別の形、または固有名詞なら「あいまいに聞き取る」をお試しください。",
			searching: "検索中…",
			more: "さらに {n} か所を表示",
			moreVideos: "さらに {n} 本の動画を表示",
			newTab: "Ctrl + クリック：新しいタブ",
			copyLink: "引用とリンクをコピー",
			copied: "コピーしました",
			reel: "続けて聞く",
			reelStop: "停止",
			reelNow: "{i} / {n} か所目",
			previous: "前の箇所",
			next: "次の箇所",
			suggestions: "目立つ言葉",
			suggestionsHint: "ここで最もよく出てくる言葉",
			listing: "動画の一覧を作成中… {n}",
			readProgress: "{done} / {total} 本の動画を読み込み済み",
			readAll: "{n} 本の動画を読み込み済み",
			withoutCaptions: "字幕なし {n} 本",
			failedCount: "失敗 {n} 件",
			retry: "再試行",
			pause: "一時停止",
			resume: "再開",
			readMore: "さらに {n} 本の動画を読み込む",
			readingCaptions: "字幕を読み込み中…",
			reload: "字幕を読み直す",
			noCaptions: "この動画には字幕がありません",
			noCaptionsHelp: "Repère は字幕を読みます。字幕がなければ何も見つけられません。新しい動画には、あとから付くことがあります。",
			errorOffline: "YouTube に接続できません。接続を確認して、もう一度お試しください。",
			errorBlocked: "YouTube が間隔を空けるよう求めています。数分待ってから再開してください。読み込んだ内容は失われません。",
			errorMissing: "見つからないか、非公開です。Repère は公開されているものだけを読みます。",
			errorFormat: "YouTube の字幕の提供方法が変わりました。拡張機能の更新が必要です。",
			errorRetry: "YouTube から正しい応答がありませんでした。もう一度お試しください。"
		},
		pl: {
			archives: "Archiwum",
			vosArchives: "Twoje archiwum",
			playlists: "Playlisty",
			dernieresVideos: "Najnowsze filmy",
			favoris: "Ulubione kanały",
			triVisites: "Najczęściej oglądane",
			triAbonnements: "Najpierw subskrypcje",
			abonne: "Subskrybujesz",
			favorisVide: "Nie ma jeszcze ulubionego kanału",
			favorisVideTexte: "Zostań co najmniej pięć minut na stronie obserwowanego kanału: pojawi się tutaj, a najczęściej oglądany będzie na górze. Twoje subskrypcje dodają się same, ale na razie żadna nie jest znana.",
			favorisSans: "Brak archiwów na ulubionych kanałach",
			favorisSansTexte: "Ani kanały, które oglądasz, ani te, które subskrybujesz, nie mają powtórek na YouTube.",
			toutesVideos: "Wszystkie filmy",
			directs: "Powtórki transmisji na żywo",
			chaineYoutube: "Kanał YouTube",
			trierPar: "Sortuj według",
			triDate: "Ostatnio dodany film",
			triNom: "Nazwa streamera",
			triNombre: "Liczba filmów",
			filtrerPar: "Filtruj według",
			toucheEntree: "Enter",
			chercheChaines: "Szukanie kanałów YouTube: {fait} z {n} {n|obserwowanego kanału|obserwowanych kanałów|obserwowanych kanałów}…",
			compteChaines: "{n} {n|obserwowany kanał|obserwowane kanały|obserwowanych kanałów}, z archiwum: {m}",
			compteBorne: "{n} {n|obserwowany kanał|obserwowane kanały|obserwowanych kanałów} (najnowsze z {total}), z archiwum: {m}",
			vosDernieres: "Twoje najnowsze filmy",
			dernieresMot: "Najnowsze filmy: {mot}",
			archivesMot: "Archiwum: {mot}",
			champArchives: "Playlista, streamer lub wypowiedziane słowo",
			chercherDit: "Szukaj „{mot}” w tym, co się mówi",
			lectureListe: "Odczyt pełnej listy obserwowanych kanałów…",
			listeReprend: "lista niepełna, odczyt wznowi się sam.",
			listeIncomplete: "lista może być niepełna.",
			relireMaintenant: "Odczytaj ponownie teraz",
			relireSuivies: "Odczytaj ponownie moje obserwowane kanały",
			muettes: "{n} {n|kanał nie odpowiedział|kanały nie odpowiedziały|kanałów nie odpowiedziało}: {noms}.",
			videVideos: "Żaden film nie ma takiej nazwy",
			videListes: "Żadna playlista nie ma takiej nazwy",
			videTexte: "Repère może poszukać tego w tym, co się mówi, film po filmie.",
			chercherMot: "Szukaj tego słowa w tym, co się mówi",
			illisibles: "Nie można odczytać archiwum",
			sansSuivie: "Nie znamy jeszcze żadnego obserwowanego kanału",
			sansSuivieTexte: "Zaloguj się na Twitch i poczekaj, aż pasek boczny się wypełni: tutaj pojawi się archiwum obserwowanych kanałów.",
			aucuneArchive: "Nie znaleziono archiwum",
			aucuneTexte: "Żaden z obserwowanych kanałów nie podaje powtórek na YouTube na swojej stronie Twitch. Możesz dodać kanał w opcjach Cowlor’s Sidebar, w części „Archiwum YouTube”.",
			nVideos: "{n} {n|film|filmy|filmów}",
			plusDeVideos: "ponad {n} {n|film|filmy|filmów}",
			nPlaylists: "{n} {n|playlista|playlisty|playlist}",
			videosVues: "Obejrzane filmy: {fait}/{n}",
			majLe: "aktualizacja {quand}",
			majTete: "Aktualizacja {quand}",
			derniereTete: "Najnowszy film {quand}",
			chaineInconnue: "Ten kanał Twitch nie istnieje",
			pageTwitch: "Strona Twitch: {nom}",
			followers: "Obserwujący: {n}",
			regarderLive: "Oglądaj na żywo",
			voirChaine: "Zobacz kanał",
			navChaine: "Kanał",
			navAccueil: "Strona główna",
			navBio: "O kanale",
			navClips: "Klipy",
			navVideos: "Filmy",
			navProgramme: "Harmonogram",
			navChat: "Czat",
			champListe: "Słowo wypowiedziane w playliście",
			champChaine: "Słowo wypowiedziane w tym archiwum",
			playlistNo: "Playlista {i}",
			chaineNo: "Kanał {i}",
			attendue: "„{mot}” zostanie wyszukane, gdy strona będzie gotowa…",
			sansVod: "Z głównego kanału pokazywane są tylko powtórki.",
			chercherVod: "Znajdź kanał z powtórkami",
			listePartie: "Tej playlisty już nie ma",
			autresPlaylists: "Zobacz inne playlisty",
			toutLire: "Odtwórz wszystko",
			ratees: "{n} {n|playlista nie mogła|playlisty nie mogły|playlist nie mogło} zostać {n|odczytana|odczytane|odczytanych}.",
			sansArchive: "Ten kanał YouTube nie ma jeszcze archiwum",
			sansLongue: "Żaden film nie trwa dłużej niż trzy minuty.",
			archivesDe: "Archiwum: {nom}",
			accesTitre: "Archiwum YouTube obserwowanych kanałów",
			accesTexte: "Ta strona czyta youtube.com z twojej przeglądarki, bez twojego konta i bez serwera. YouTube otrzymuje nazwy obserwowanych przez ciebie kanałów, aby znaleźć ich powtórki. Przeglądarka najpierw zapyta cię o zgodę.",
			rechargerPage: "Odśwież stronę",
			autoriserAcces: "Zezwól na dostęp do YouTube",
			pasSuivie: "Nie obserwujesz kanału {nom}",
			videoSansChaine: "Ten film nie należy do żadnego obserwowanego kanału",
			limiteSuivies: "Archiwum ogranicza się do kanałów, które obserwujesz na Twitch. O pozostałe YouTube nie jest pytany.",
			voirChaineTwitch: "Zobacz kanał na Twitch",
			pageRatee: "Nie udało się wyświetlić tej strony",
			imprevu: "Wydarzyło się coś nieoczekiwanego.",
			afficherRepere: "Pokaż Repère",
			vue: "Obejrzane",
			toutVu: "Wszystko obejrzane",
			titreVu: "{titre}, już obejrzane",
			titreToutVu: "{titre}, wszystko obejrzane",
			optionsPour: "Więcej opcji: {titre}",
			videosAvant: "Poprzednie filmy",
			videosApres: "Następne filmy",
			video: "Film",
			lecteur: "Odtwarzacz YouTube",
			nonLue: "YouTube nie odtwarza tego filmu tutaj.",
			ouvrirLa: "Otwórz go w YouTube",
			archiveYT: "Archiwum YouTube",
			videoYT: "Film z YouTube",
			place: "film {i} z {n}",
			ouvrirYT: "Otwórz w YouTube",
			vueRetirer: "Obejrzane: usuń znacznik",
			retirerCoche: "Usuń znacznik",
			marquerVue: "Oznacz jako obejrzane",
			marquerNonVue: "Oznacz jako nieobejrzane",
			lienCopie: "Skopiowano link",
			partager: "Udostępnij",
			plusOptions: "Więcej opcji",
			autresVideos: "Inne filmy",
			memePlaylist: "W tej samej playliście",
			toutAfficher: "Pokaż wszystko",
			copierLien: "Kopiuj link",
			maListe: "Moja lista",
			aReprendre: "Kontynuuj oglądanie",
			reste: "zostało {duree}",
			repriseOter: "Usuń z „Kontynuuj oglądanie”",
			plusTard: "Do obejrzenia później",
			plusTardDe: "Do obejrzenia później: {titre}",
			plusTardOter: "Usuń z „Do obejrzenia później”",
			depuisDebut: "Od początku",
			titreCommence: "{titre}, obejrzane w {n}%",
			repriseA: "Odtwarzanie rusza od {t}, od ostatnio oglądanego miejsca.",
			jai: "Mam",
			jaiTout: "dużo czasu",
			jaiAide: "Pokazuje tylko filmy, które mieszczą się w tym czasie. W rozpoczętym filmie liczy się to, co zostało.",
			rienTient: "Żaden film nie mieści się w {duree}",
			surprends: "Zaskocz mnie",
			surprendsAide: "Odtwarza losową, nieobejrzaną powtórkę z obserwowanych kanałów.",
			surpriseRien: "Tym razem nie znaleziono nieobejrzanej powtórki. Spróbuj ponownie: wylosowane zostaną inne kanały.",
			surpriseRienEn: "Tym razem nie znaleziono nieobejrzanej powtórki krótszej niż {duree}. Spróbuj ponownie albo wybierz więcej czasu.",
			surpriseAutre: "Inna",
			momentGarder: "Zapisz ten moment",
			momentAide: "Zapisuje to, co przed chwilą się wydarzyło, w razie potrzeby z notatką. Znajdziesz to na karcie „Moja lista”.",
			momentGarde: "Zapisano moment: {t}",
			momentTot: "Zacznij wcześniej",
			momentTard: "Zacznij później",
			momentNote: "Notatka (opcjonalnie)",
			momentOter: "Usuń ten moment",
			momentsGardes: "Zapisane momenty",
			vosMots: "Twoje słowa",
			livesManques: "Przegapione streamy",
			livesManquesTexte: "Odbyły się pod twoją nieobecność, a ich archiwum jest już w sieci.",
			liveDu: "Stream z {jour}",
			manqueOter: "Usuń z tej listy",
			entreGuillemets: "„{mot}”",
			motsRien: "Na razie w żadnym nowym filmie z archiwum nie padają. Gdy to się stanie, przy „Archiwum” pojawi się znaczek.",
			motsOptions: "Otwórz opcje",
			motPassages: "Wszystkie fragmenty ({n})",
			motOter: "Usuń to powiadomienie",
			motDit: "Pada tu słowo „{mot}”",
			nouveau: "Nowe",
			alertesN: "Nowe filmy z Twoim słowem: {n}",
			archivesAlertes: "Archiwum, nowe filmy z Twoim słowem: {n}",
			pausesSauter: "Pomijaj przerwy",
			pausesAide: "Gdy przez ponad pół minuty nikt nic nie mówi, odtwarzanie przechodzi do następnej wypowiedzi. Dotyczy wszystkich filmów.",
			pausesCompte: "Przerwy do pominięcia w tym filmie: {n}, łącznie {duree}.",
			pausesAucune: "W tym filmie nie ma długich przerw.",
			pausesMusique: "Jest tu dużo muzyki: nic nie jest pomijane.",
			pausesMuette: "Ten film nie ma napisów: nie da się znaleźć przerw.",
			pausesPanne: "Nie udało się odczytać napisów.",
			doubleVoir: "Znajdź ten moment u {nom}",
			doubleAide: "Jeśli nagranie z archiwum {nom} pokazuje tę samą scenę, odtwarza się obok tego, co do sekundy.",
			doubleCherche: "Szukanie w archiwum {nom}…",
			doubleAbsent: "Żadne nagranie z archiwum {nom} nie pokazuje tego momentu.",
			doubleMuette: "Bez napisów w tym filmie nie da się znaleźć tego samego momentu gdzie indziej.",
			doubleNom: "Dwa punkty widzenia",
			doubleSon: "Dźwięk",
			doubleCale: "Oba filmy odtwarzają się razem.",
			doubleDehors: "Tego fragmentu nie ma w nagraniu {nom}.",
			doubleRefus: "YouTube nie pozwala odtworzyć tutaj filmu {nom}.",
			doubleOuvrir: "Otwórz nagranie {nom}",
			doubleFermer: "Wróć do jednego filmu",
			pausePassee: "Pominięto przerwę: {duree}",
			pauseRevenir: "Wróć",
			listeOrdre: "Przeciągnij kartę, aby zmienić jej miejsce, albo użyj jej menu „…”.",
			placerTete: "Przenieś na początek",
			placerAvant: "O jedno miejsce wcześniej",
			placerApres: "O jedno miejsce później",
			placeListe: "{titre}: {i} z {n}",
			oterVues: "Usuń obejrzane filmy",
			suiteListe: "Następne na twojej liście",
			listeVide: "Twoja lista jest pusta",
			listeVideTexte: "Rozpoczęty film trafia tu sam i rusza od miejsca, w którym go przerwano. Aby odłożyć film, najedź na jego kartę i kliknij zakładkę. Trafiają tu też momenty zapisane w trakcie filmu.",
			jeux: "Gry",
			decouvrir: "Odkrywaj",
			fondsCompte: "Z archiwów {n} {n|kanału|kanałów|kanałów}.",
			fondsLoin: "Cofnij się dalej w czasie",
			fondsLoinAide: "Wczytuje do dwustu starszych filmów na kanał",
			jeuCompte: "{n} {n|film|filmy|filmów} · {m} {m|kanał|kanały|kanałów}",
			tousJeux: "Wszystkie gry",
			triJeu: "Nazwa gry",
			jeuMuet: "Twitch nie odpowiedział: może brakować niektórych gier.",
			jeuxRien: "Nie rozpoznano żadnej gry",
			jeuxRienTexte: "Gra dostaje swój rząd, gdy dwa filmy mają jej nazwę w tytule.",
			jeuVideos: "Wszystkie filmy z gry {jeu}",
			ceJour: "Tego dnia",
			ceJourTexte: "Co twoje kanały opublikowały w poprzednich latach w okolicach dnia {jour}.",
			jourRien: "W wczytanych archiwach nie ma nic z okolic tej daty.",
			jourPlus: "Zobacz wcześniejsze lata",
			duos: "Duety",
			duosTexte: "Filmy, których tytuł wymienia inny kanał, który obserwujesz.",
			duosRien: "Żaden tytuł nie wymienia innego obserwowanego kanału.",
			duosTous: "Wszystkie",
			duosN: "{n} {n|duet|duety|duetów}",
			avec: "razem z {noms}",
			pasSaChaine: "To nie ten kanał",
			partenaire: "Zweryfikowany partner",
			pasDAutre: "YouTube nie znajduje innego.",
			aucuneChaine: "YouTube nie znajduje kanału o tej nazwie.",
			adresseYT: "Adres YouTube",
			ouCollez: "Albo wklej adres kanału lub playlisty",
			ajouter: "Dodaj",
			rechercheYT: "Wyszukiwanie w YouTube…",
			choisissez: "Wybierz kanał z powtórkami albo wklej jego adres.",
			sansRediff: "Na swojej stronie Twitch {nom} nie podaje własnego kanału YouTube z playlistą „VOD”, „rediff” lub „replay” ani z minionymi transmisjami. Wyszukiwanie na YouTube też żadnego nie znalazło.",
			sansLien: "{nom} nie podaje linku do YouTube na swojej stronie Twitch, a żaden znaleziony kanał do niej nie odsyła.",
			chercherYT: "Szukaj w YouTube",
			bonneChaine: "Czy to właściwy kanał?",
			sansAccord: "Nic nie jest dodawane bez twojej zgody.",
			voir: "Zobacz",
			cestElle: "To ten",
			repereNom: "Repère: szukaj wypowiedzianego słowa",
			reduire: "Zwiń Repère",
			fermerRepere: "Zamknij Repère",
			repereDit: "Znajdź słowo wypowiedziane w archiwum i przejdź prosto do tego momentu.",
			videosPage: "{n} {n|film|filmy|filmów} na stronie",
			playlistsPage: "{n} {n|playlista|playlisty|playlist} na stronie",
			rienFouiller: "Nie ma czego przeszukać",
			rienTexte: "Strona nie pokazuje jeszcze żadnego archiwum albo YouTube nie odpowiedział.",
			listesCoupees: "{n} {n|playlisty|playlist|playlist} nie udało się odczytać w całości.",
			videosPlus: "Jeszcze {n} {n|film|filmy|filmów} na stronie.",
			playlistsPlus: "Jeszcze {n} {n|playlista|playlisty|playlist} na stronie.",
			chercherAussi: "Szukaj także w nich",
			ecrivez: "Wpisz słowo: Repère znajdzie moment, w którym pada.",
			bulleTexte: "Znajdź powtórki na YouTube obserwowanych kanałów bez wychodzenia z Twitch. Aby je znaleźć, nazwy tych kanałów są wysyłane do YouTube. Przeglądarka zapyta o dostęp do youtube.com.",
			coupee: "Rozszerzenie zostało właśnie zaktualizowane. Odśwież tę stronę, aby kontynuować.",
			desactivees: "Archiwum jest wyłączone. Aby włączyć je później: to kółko zębate, potem Opcje.",
			bulleTitre: "Twoje archiwum YouTube",
			autoriser: "Zezwól",
			nonMerci: "Nie, dziękuję",
			fermer: "Zamknij",
			bulleNouveau: "Nowość: twoje archiwum YouTube",
			panneBlocked: "YouTube uważa tę sieć za zbyt aktywną i prosi o zwolnienie. Spróbuj ponownie za dziesięć minut.",
			panneOffline: "YouTube jest nieosiągalny. Sprawdź połączenie.",
			panneMissing: "Ta strona już nie istnieje na YouTube albo jest prywatna.",
			panneFormat: "YouTube coś zmienił: rozszerzenie nie potrafi już odczytać tej strony.",
			panneRetry: "YouTube nie odpowiedział. Spróbuj ponownie za chwilę.",
			dejaVue: "już obejrzane",
			dernieresArchives: "Najnowsze z archiwum",
			moins: "Mniej z archiwum",
			plus: "Więcej z archiwum",
			pasAdresse: "To nie jest adres kanału ani playlisty YouTube.",
			adresseInconnue: "YouTube nie zna tego adresu.",
			detailListe: "playlista, {videos}",
			detailListeMaj: "playlista, {videos}, aktualizacja {quand}",
			detailListeVide: "pusta playlista",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "brak playlist",
			derniereVideo: "najnowszy film {quand}",
			sansRecente: "brak nowych filmów w archiwum",
			plusSuivie: "nie obserwujesz już tego kanału",
			playlistsRediff: "{n} {n|playlista|playlisty|playlist} z powtórkami",
			rediffDirects: "powtórki transmisji na żywo",
			twitchInconnue: "Żaden kanał Twitch nie ma takiej nazwy.",
			pasSuivieNom: "Nie obserwujesz kanału {nom} na Twitch: archiwum ogranicza się do obserwowanych kanałów.",
			scopeVideo: "Film",
			scopePlaylist: "Playlista",
			scopeChannel: "Kanał",
			scopes: "Gdzie szukać",
			placeholderWord: "Słowo, kilka słów lub „wyrażenie”",
			placeholderMeaning: "Temat, własnymi słowami",
			clear: "Wyczyść",
			optWhole: "Całe słowo",
			optWholeHelp: "Pomija dłuższe słowa: „kot” nie znajdzie już „kotleta”.",
			optFuzzy: "Tolerancyjny słuch",
			optFuzzyHelp: "Przyjmuje też zapisy, które brzmią niemal tak samo: przydatne przy nazwach własnych, które napisy automatyczne często przekręcają.",
			optTranslate: "Tłumacz",
			optTranslateHelp: "Szuka też tłumaczenia twoich słów w języku filmu.",
			optMeaning: "Według znaczenia",
			optMeaningHelp: "Szuka tematu, nawet jeśli dokładne słowa nie padają.",
			near: "Odstęp między słowami",
			nearSeconds: "poniżej {s} s",
			nearAll: "cały film",
			heardAs: "Usłyszane także jako",
			refuse: "Nie szukaj już „{word}”",
			alsoSearching: "Szukane wyrażenia",
			relatedWords: "Często mówione w tym samym momencie",
			addWord: "Szukaj także „{word}”",
			meaningNoAi: "AI przeglądarki Chrome jest tu niedostępna: Repère podsuwa słowa często mówione w tym samym momencie.",
			meaningDownload: "AI przeglądarki Chrome trzeba raz pobrać (kilka GB).",
			meaningBusy: "Szukanie podobnych wyrażeń…",
			download: "Pobierz",
			downloading: "Pobieranie: {percent}%",
			translatedAs: "Tłumaczenie na: {lang}",
			translateDownload: "Tłumaczenie na ten język ({lang}) wymaga niewielkiego pobrania.",
			translateNone: "Chrome nie potrafi tłumaczyć na ten język ({lang}) na tym komputerze.",
			passages: "{n} {n|fragment|fragmenty|fragmentów}",
			inVideos: "w {n} {n|filmie|filmach|filmach}",
			noResult: "Nie znaleziono fragmentu",
			noResultYet: "Na razie nic…",
			noResultTips: "Spróbuj jednego słowa, innej formy albo „Tolerancyjnego słuchu” przy nazwie własnej.",
			searching: "Szukanie…",
			more: "Pokaż jeszcze {n} {n|fragment|fragmenty|fragmentów}",
			moreVideos: "Pokaż jeszcze {n} {n|film|filmy|filmów}",
			newTab: "Ctrl + klik: nowa karta",
			copyLink: "Kopiuj cytat i link",
			copied: "Skopiowano",
			reel: "Słuchaj po kolei",
			reelStop: "Zatrzymaj",
			reelNow: "Fragment {i} z {n}",
			previous: "Poprzedni fragment",
			next: "Następny fragment",
			suggestions: "Charakterystyczne słowa",
			suggestionsHint: "Słowa, które najczęściej się tu powtarzają",
			listing: "Wczytywanie listy filmów… {n}",
			readProgress: "Odczytane filmy: {done} / {total}",
			readAll: "{n} {n|odczytany film|odczytane filmy|odczytanych filmów}",
			withoutCaptions: "bez napisów: {n}",
			failedCount: "nieudane: {n}",
			retry: "Spróbuj ponownie",
			pause: "Wstrzymaj",
			resume: "Wznów",
			readMore: "Odczytaj jeszcze {n} {n|film|filmy|filmów}",
			readingCaptions: "Odczyt napisów…",
			reload: "Odczytaj napisy ponownie",
			noCaptions: "Ten film nie ma napisów",
			noCaptionsHelp: "Repère czyta napisy: bez nich niczego nie znajdzie. Nowy film może je dostać później.",
			errorOffline: "YouTube jest nieosiągalny. Sprawdź połączenie i spróbuj ponownie.",
			errorBlocked: "YouTube prosi o zwolnienie. Odczekaj kilka minut i wznów: nic z tego, co odczytano, nie przepada.",
			errorMissing: "Nie znaleziono albo prywatne: Repère czyta tylko to, co publiczne.",
			errorFormat: "YouTube zmienił sposób podawania napisów. Potrzebna jest aktualizacja rozszerzenia.",
			errorRetry: "YouTube nie odpowiedział poprawnie. Spróbuj ponownie."
		},
		pt_BR: {
			archives: "Arquivo",
			vosArchives: "Seu arquivo",
			playlists: "Playlists",
			dernieresVideos: "Últimos vídeos",
			favoris: "Canais favoritos",
			triVisites: "Mais assistidos",
			triAbonnements: "Inscrições primeiro",
			abonne: "Inscrito",
			favorisVide: "Ainda não há canal favorito",
			favorisVideTexte: "Fique pelo menos cinco minutos na página de um canal que você segue: ele aparecerá aqui, com o mais assistido no topo. As suas inscrições entram sozinhas, mas nenhuma é conhecida por enquanto.",
			favorisSans: "Nenhum arquivo nos seus canais favoritos",
			favorisSansTexte: "Nem os canais que você assiste nem os das suas inscrições têm reprises no YouTube.",
			toutesVideos: "Todos os vídeos",
			directs: "Gravações das lives",
			chaineYoutube: "Canal do YouTube",
			trierPar: "Ordenar por",
			triDate: "Último vídeo adicionado",
			triNom: "Nome do streamer",
			triNombre: "Número de vídeos",
			filtrerPar: "Filtrar por",
			toucheEntree: "Enter",
			chercheChaines: "Procurando os canais do YouTube: {fait} de {n} {n|canal seguido|canais seguidos}…",
			compteChaines: "{n} {n|canal seguido|canais seguidos}, {m} com arquivo",
			compteBorne: "{n} {n|canal seguido|canais seguidos} (os mais recentes de {total}), {m} com arquivo",
			vosDernieres: "Seus últimos vídeos",
			dernieresMot: "Últimos vídeos: {mot}",
			archivesMot: "Arquivo: {mot}",
			champArchives: "Playlist, streamer ou palavra dita",
			chercherDit: "Procurar “{mot}” no que é dito",
			lectureListe: "Lendo a lista completa dos seus canais seguidos…",
			listeReprend: "lista incompleta, a leitura vai continuar sozinha.",
			listeIncomplete: "a lista pode estar incompleta.",
			relireMaintenant: "Ler de novo agora",
			relireSuivies: "Ler de novo meus canais seguidos",
			muettes: "{n} {n|canal não respondeu|canais não responderam}: {noms}.",
			videVideos: "Nenhum vídeo tem esse nome",
			videListes: "Nenhuma playlist tem esse nome",
			videTexte: "O Repère pode procurar no que é dito, vídeo por vídeo.",
			chercherMot: "Procurar esta palavra no que é dito",
			illisibles: "Não foi possível ler o arquivo",
			sansSuivie: "Nenhum canal seguido é conhecido ainda",
			sansSuivieTexte: "Entre na Twitch e deixe a barra lateral se preencher: o arquivo dos seus canais seguidos vai aparecer aqui.",
			aucuneArchive: "Nenhum arquivo encontrado",
			aucuneTexte: "Nenhum dos seus canais seguidos cita gravações no YouTube na página da Twitch. Você pode adicionar um nas opções do Cowlor’s Sidebar, em “Arquivo do YouTube”.",
			nVideos: "{n} {n|vídeo|vídeos}",
			plusDeVideos: "mais de {n} {n|vídeo|vídeos}",
			nPlaylists: "{n} {n|playlist|playlists}",
			videosVues: "{fait}/{n} {n|vídeo visto|vídeos vistos}",
			majLe: "atualizada {quand}",
			majTete: "Atualizada {quand}",
			derniereTete: "Último vídeo {quand}",
			chaineInconnue: "Este canal da Twitch não existe",
			pageTwitch: "Página da Twitch de {nom}",
			followers: "{n} seguidores",
			regarderLive: "Assistir à live",
			voirChaine: "Ver o canal",
			navChaine: "Canal",
			navAccueil: "Início",
			navBio: "Sobre",
			navClips: "Clipes",
			navVideos: "Vídeos",
			navProgramme: "Programação",
			navChat: "Chat",
			champListe: "Uma palavra dita na playlist",
			champChaine: "Uma palavra dita neste arquivo",
			playlistNo: "Playlist {i}",
			chaineNo: "Canal {i}",
			attendue: "“{mot}” será procurado assim que a página estiver pronta…",
			sansVod: "Do canal principal, só as gravações são mostradas.",
			chercherVod: "Procurar o canal de gravações",
			listePartie: "Esta playlist não existe mais",
			autresPlaylists: "Ver as outras playlists",
			toutLire: "Reproduzir tudo",
			ratees: "{n} {n|playlist não pôde ser lida|playlists não puderam ser lidas}.",
			sansArchive: "Este canal do YouTube ainda não tem arquivo",
			sansLongue: "Nenhum vídeo com mais de três minutos.",
			archivesDe: "Arquivo de {nom}",
			accesTitre: "O arquivo do YouTube dos seus canais seguidos",
			accesTexte: "Esta página lê youtube.com a partir do seu navegador, sem a sua conta e sem servidor. O YouTube recebe os nomes dos canais que você segue, para encontrar as gravações deles. O navegador pede a sua permissão antes.",
			rechargerPage: "Recarregar a página",
			autoriserAcces: "Permitir o acesso ao YouTube",
			pasSuivie: "Você não segue {nom}",
			videoSansChaine: "Este vídeo não pertence a nenhum canal que você segue",
			limiteSuivies: "O arquivo se limita aos canais que você segue na Twitch. Nada é pedido ao YouTube para os outros.",
			voirChaineTwitch: "Ver o canal na Twitch",
			pageRatee: "Não foi possível mostrar esta página",
			imprevu: "Algo inesperado aconteceu.",
			afficherRepere: "Mostrar o Repère",
			vue: "Visto",
			toutVu: "Tudo visto",
			titreVu: "{titre}, já visto",
			titreToutVu: "{titre}, tudo visto",
			optionsPour: "Mais opções para {titre}",
			videosAvant: "Vídeos anteriores",
			videosApres: "Próximos vídeos",
			video: "Vídeo",
			lecteur: "Player do YouTube",
			nonLue: "O YouTube não reproduz este vídeo aqui.",
			ouvrirLa: "Abrir no YouTube",
			archiveYT: "Arquivo do YouTube",
			videoYT: "Vídeo do YouTube",
			place: "vídeo {i} de {n}",
			ouvrirYT: "Abrir no YouTube",
			vueRetirer: "Visto: remover a marca",
			retirerCoche: "Remover a marca",
			marquerVue: "Marcar como visto",
			marquerNonVue: "Marcar como não visto",
			lienCopie: "Link copiado",
			partager: "Compartilhar",
			plusOptions: "Mais opções",
			autresVideos: "Outros vídeos",
			memePlaylist: "Na mesma playlist",
			toutAfficher: "Ver tudo",
			copierLien: "Copiar o link",
			maListe: "Minha lista",
			aReprendre: "Continuar assistindo",
			reste: "faltam {duree}",
			repriseOter: "Remover de “Continuar assistindo”",
			plusTard: "Assistir mais tarde",
			plusTardDe: "Assistir mais tarde: {titre}",
			plusTardOter: "Remover de “Assistir mais tarde”",
			depuisDebut: "Desde o início",
			titreCommence: "{titre}, {n}% visto",
			repriseA: "A reprodução continua em {t}, onde você parou.",
			jai: "Tenho",
			jaiTout: "todo o tempo",
			jaiAide: "Mostrar só os vídeos que cabem nesse tempo. De um vídeo já começado, conta o que falta ver.",
			rienTient: "Nenhum vídeo cabe em {duree}",
			surprends: "Me surpreenda",
			surprendsAide: "Toca uma gravação que você nunca viu, ao acaso entre os canais que segue.",
			surpriseRien: "Desta vez não foi encontrada nenhuma gravação nunca vista. Tente de novo: outros canais serão sorteados.",
			surpriseRienEn: "Desta vez não foi encontrada nenhuma gravação nunca vista com menos de {duree}. Tente de novo ou escolha mais tempo.",
			surpriseAutre: "Outra",
			momentGarder: "Salvar este momento",
			momentAide: "Salva o que acabou de acontecer, com uma nota se quiser. Fica em “Minha lista”.",
			momentGarde: "Momento salvo em {t}",
			momentTot: "Começar antes",
			momentTard: "Começar depois",
			momentNote: "Uma nota, se quiser",
			momentOter: "Remover este momento",
			momentsGardes: "Momentos salvos",
			vosMots: "Suas palavras",
			livesManques: "Lives que você perdeu",
			livesManquesTexte: "Aconteceram na sua ausência, e o arquivo já está no ar.",
			liveDu: "Live de {jour}",
			manqueOter: "Remover desta lista",
			entreGuillemets: "“{mot}”",
			motsRien: "Por enquanto, nenhum arquivo novo as menciona. Quando isso acontecer, um aviso vai aparecer em “Arquivo”.",
			motsOptions: "Abrir as opções",
			motPassages: "Todos os trechos ({n})",
			motOter: "Remover este aviso",
			motDit: "Mencionam “{mot}”",
			nouveau: "Novo",
			alertesN: "{n} {n|arquivo novo menciona|arquivos novos mencionam} uma das suas palavras",
			archivesAlertes: "Arquivo, {n} {n|arquivo novo menciona|arquivos novos mencionam} uma das suas palavras",
			pausesSauter: "Pular as pausas",
			pausesAide: "Quando ninguém fala por mais de meio minuto, a reprodução passa para a próxima voz. Vale para todos os vídeos.",
			pausesCompte: "{n} {n|pausa|pausas} para pular neste vídeo, {duree} no total.",
			pausesAucune: "Nenhuma pausa longa neste vídeo.",
			pausesMusique: "Há muita música aqui: nada é pulado.",
			pausesMuette: "Este vídeo não tem legendas: não dá para encontrar as pausas.",
			pausesPanne: "Não foi possível ler as legendas.",
			doubleVoir: "Procurar este momento em {nom}",
			doubleAide: "Se um arquivo de {nom} mostra a mesma cena, ele passa ao lado deste, no mesmo segundo.",
			doubleCherche: "Procurando nos arquivos de {nom}…",
			doubleAbsent: "Nenhum arquivo de {nom} mostra este momento.",
			doubleMuette: "Sem legendas neste vídeo, não dá para encontrar o mesmo momento em outro.",
			doubleNom: "Dois pontos de vista",
			doubleSon: "Som de",
			doubleCale: "Os dois vídeos avançam juntos.",
			doubleDehors: "Esta parte não está no arquivo de {nom}.",
			doubleRefus: "O YouTube não permite reproduzir o vídeo de {nom} aqui.",
			doubleOuvrir: "Abrir o arquivo de {nom}",
			doubleFermer: "Voltar a um só vídeo",
			pausePassee: "Pausa pulada: {duree}",
			pauseRevenir: "Voltar",
			listeOrdre: "Arraste um cartão para mudá-lo de lugar, ou use o menu “…” dele.",
			placerTete: "Colocar em primeiro",
			placerAvant: "Adiantar uma posição",
			placerApres: "Recuar uma posição",
			placeListe: "{titre}: {i} de {n}",
			oterVues: "Remover os vídeos vistos",
			suiteListe: "A seguir, na sua lista",
			listeVide: "Sua lista está vazia",
			listeVideTexte: "Um vídeo começado vem para cá sozinho e continua de onde você parou. Para guardar um, passe o mouse no cartão dele e clique no marcador. Os momentos que você salva durante um vídeo também vêm para cá.",
			jeux: "Jogos",
			decouvrir: "Descobrir",
			fondsCompte: "Com base nos arquivos de {n} {n|canal|canais}.",
			fondsLoin: "Voltar mais no tempo",
			fondsLoinAide: "Lê até duzentos vídeos mais antigos por canal",
			jeuCompte: "{n} {n|vídeo|vídeos} · {m} {m|canal|canais}",
			tousJeux: "Todos os jogos",
			triJeu: "Nome do jogo",
			jeuMuet: "O Twitch não respondeu: alguns jogos podem estar faltando.",
			jeuxRien: "Nenhum jogo reconhecido",
			jeuxRienTexte: "Um jogo ganha a sua fileira assim que dois vídeos trazem o nome dele no título.",
			jeuVideos: "Todos os vídeos de {jeu}",
			ceJour: "Neste dia",
			ceJourTexte: "O que os seus canais publicaram por volta de {jour} em anos anteriores.",
			jourRien: "Nada por volta desta data nos arquivos lidos.",
			jourPlus: "Ver os anos anteriores",
			duos: "Duplas",
			duosTexte: "Os vídeos cujo título cita outro canal que você segue.",
			duosRien: "Nenhum título cita outro canal que você segue.",
			duosTous: "Todas",
			duosN: "{n} {n|dupla|duplas}",
			avec: "com {noms}",
			pasSaChaine: "Não é o canal certo",
			partenaire: "Parceiro verificado",
			pasDAutre: "O YouTube não encontra outro.",
			aucuneChaine: "O YouTube não encontra nenhum canal com esse nome.",
			adresseYT: "Endereço do YouTube",
			ouCollez: "Ou cole o endereço do canal ou de uma playlist",
			ajouter: "Adicionar",
			rechercheYT: "Procurando no YouTube…",
			choisissez: "Escolha o canal de gravações ou cole o endereço dele.",
			sansRediff: "Na página da Twitch, {nom} não cita nenhum canal próprio do YouTube com playlist “VOD”, “rediff” ou “replay”, ou com lives anteriores. A busca no YouTube também não encontrou nenhum.",
			sansLien: "{nom} não informa nenhum link do YouTube na página da Twitch, e nenhum canal encontrado aponta para ela.",
			chercherYT: "Procurar no YouTube",
			bonneChaine: "É o canal certo?",
			sansAccord: "Nada é adicionado sem a sua permissão.",
			voir: "Ver",
			cestElle: "É este",
			repereNom: "Repère: procurar uma palavra dita",
			reduire: "Recolher o Repère",
			fermerRepere: "Fechar o Repère",
			repereDit: "Encontre uma palavra dita no arquivo e vá direto ao momento em que ela é dita.",
			videosPage: "{n} {n|vídeo|vídeos} da página",
			playlistsPage: "{n} {n|playlist|playlists} da página",
			rienFouiller: "Nada para procurar",
			rienTexte: "A página ainda não mostra nenhum arquivo, ou o YouTube não respondeu.",
			listesCoupees: "{n} {n|playlist não pôde ser lida|playlists não puderam ser lidas} por inteiro.",
			videosPlus: "Mais {n} {n|vídeo|vídeos} na página.",
			playlistsPlus: "Mais {n} {n|playlist|playlists} na página.",
			chercherAussi: "Procurar neles também",
			ecrivez: "Digite uma palavra: o Repère encontra o momento em que ela é dita.",
			bulleTexte: "Encontre as gravações no YouTube dos canais que você segue, sem sair da Twitch. Para encontrá-las, os nomes desses canais são enviados ao YouTube. O navegador vai pedir acesso a youtube.com.",
			coupee: "A extensão acabou de ser atualizada. Recarregue esta página para continuar.",
			desactivees: "O arquivo está desativado. Para ativar depois: esta engrenagem e depois Opções.",
			bulleTitre: "Seu arquivo do YouTube",
			autoriser: "Permitir",
			nonMerci: "Não, obrigado",
			fermer: "Fechar",
			bulleNouveau: "Novidade: seu arquivo do YouTube",
			panneBlocked: "O YouTube acha esta rede ativa demais e pede para ir mais devagar. Tente de novo em dez minutos.",
			panneOffline: "Não foi possível acessar o YouTube. Verifique sua conexão.",
			panneMissing: "Esta página não existe mais no YouTube, ou é privada.",
			panneFormat: "O YouTube mudou alguma coisa: a extensão não consegue mais ler esta página.",
			panneRetry: "O YouTube não respondeu. Tente de novo em instantes.",
			dejaVue: "já visto",
			dernieresArchives: "Últimos arquivos",
			moins: "Menos arquivos",
			plus: "Mais arquivos",
			pasAdresse: "Não é o endereço de um canal ou de uma playlist do YouTube.",
			adresseInconnue: "O YouTube não conhece este endereço.",
			detailListe: "playlist, {videos}",
			detailListeMaj: "playlist, {videos}, atualizada {quand}",
			detailListeVide: "playlist sem arquivos",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "nenhuma playlist",
			derniereVideo: "último vídeo {quand}",
			sansRecente: "nenhum arquivo recente",
			plusSuivie: "você não segue mais este canal",
			playlistsRediff: "{n} {n|playlist|playlists} de gravações",
			rediffDirects: "gravações das lives",
			twitchInconnue: "Nenhum canal da Twitch tem esse nome.",
			pasSuivieNom: "Você não segue {nom} na Twitch: o arquivo se limita aos canais que você segue.",
			scopeVideo: "Vídeo",
			scopePlaylist: "Playlist",
			scopeChannel: "Canal",
			scopes: "Onde procurar",
			placeholderWord: "Uma palavra, várias ou \"uma expressão\"",
			placeholderMeaning: "Um assunto, com as suas palavras",
			clear: "Limpar",
			optWhole: "Palavra inteira",
			optWholeHelp: "Ignora palavras mais longas: “sol” não encontra mais “soldado”.",
			optFuzzy: "Ouvido tolerante",
			optFuzzyHelp: "Aceita também grafias que soam quase iguais: útil para nomes próprios, que as legendas automáticas costumam errar.",
			optTranslate: "Traduzir",
			optTranslateHelp: "Procura também a tradução das suas palavras no idioma do vídeo.",
			optMeaning: "Por sentido",
			optMeaningHelp: "Procura um assunto mesmo que as palavras exatas não sejam ditas.",
			near: "Distância entre as palavras",
			nearSeconds: "menos de {s} s",
			nearAll: "o vídeo todo",
			heardAs: "Também ouvido como",
			refuse: "Não procurar mais “{word}”",
			alsoSearching: "Expressões procuradas",
			relatedWords: "Ditas com frequência no mesmo momento",
			addWord: "Procurar também “{word}”",
			meaningNoAi: "A IA do Chrome não está disponível aqui: o Repère sugere as palavras ditas com frequência no mesmo momento.",
			meaningDownload: "A IA do Chrome precisa ser baixada uma vez (vários GB).",
			meaningBusy: "Procurando expressões parecidas…",
			download: "Baixar",
			downloading: "Download: {percent}%",
			translatedAs: "Traduzido para {lang}",
			translateDownload: "Traduzir para este idioma ({lang}) exige um pequeno download.",
			translateNone: "O Chrome não consegue traduzir para este idioma ({lang}) neste computador.",
			passages: "{n} {n|trecho|trechos}",
			inVideos: "em {n} {n|vídeo|vídeos}",
			noResult: "Nenhum trecho encontrado",
			noResultYet: "Nada por enquanto…",
			noResultTips: "Tente uma só palavra, outra forma ou “Ouvido tolerante” para um nome próprio.",
			searching: "Procurando…",
			more: "Mostrar mais {n} {n|trecho|trechos}",
			moreVideos: "Mostrar mais {n} {n|vídeo|vídeos}",
			newTab: "Ctrl + clique: nova aba",
			copyLink: "Copiar a citação e o link",
			copied: "Copiado",
			reel: "Ouvir em sequência",
			reelStop: "Parar",
			reelNow: "Trecho {i} de {n}",
			previous: "Trecho anterior",
			next: "Próximo trecho",
			suggestions: "Palavras marcantes",
			suggestionsHint: "As palavras que mais aparecem aqui",
			listing: "Listando os vídeos… {n}",
			readProgress: "{done} / {total} vídeos lidos",
			readAll: "{n} {n|vídeo lido|vídeos lidos}",
			withoutCaptions: "{n} sem legendas",
			failedCount: "{n} {n|falha|falhas}",
			retry: "Tentar de novo",
			pause: "Pausar",
			resume: "Continuar",
			readMore: "Ler mais {n} vídeos",
			readingCaptions: "Lendo as legendas…",
			reload: "Ler as legendas de novo",
			noCaptions: "Este vídeo não tem legendas",
			noCaptionsHelp: "O Repère lê as legendas: sem elas, não encontra nada. Um vídeo recente pode recebê-las mais tarde.",
			errorOffline: "Não foi possível acessar o YouTube. Verifique a conexão e tente de novo.",
			errorBlocked: "O YouTube pede para ir mais devagar. Espere alguns minutos e continue: nada do que foi lido se perde.",
			errorMissing: "Não encontrado ou privado: o Repère só lê o que é público.",
			errorFormat: "O YouTube mudou a forma de fornecer as legendas. É necessária uma atualização da extensão.",
			errorRetry: "O YouTube não respondeu corretamente. Tente de novo."
		},
		pt_PT: {
			archives: "Arquivo",
			vosArchives: "O teu arquivo",
			playlists: "Playlists",
			dernieresVideos: "Últimos vídeos",
			favoris: "Canais favoritos",
			triVisites: "Mais vistos",
			triAbonnements: "Subscrições primeiro",
			abonne: "Subscrito",
			favorisVide: "Ainda não há canal favorito",
			favorisVideTexte: "Fica pelo menos cinco minutos na página de um canal que segues: aparecerá aqui, com o mais visto no topo. As tuas subscrições juntam-se sozinhas, mas por agora nenhuma é conhecida.",
			favorisSans: "Nenhum arquivo nos teus canais favoritos",
			favorisSansTexte: "Nem os canais que vês nem os das tuas subscrições têm repetições no YouTube.",
			toutesVideos: "Todos os vídeos",
			directs: "Gravações dos diretos",
			chaineYoutube: "Canal do YouTube",
			trierPar: "Ordenar por",
			triDate: "Último vídeo adicionado",
			triNom: "Nome do streamer",
			triNombre: "Número de vídeos",
			filtrerPar: "Filtrar por",
			toucheEntree: "Enter",
			chercheChaines: "A procurar os canais do YouTube: {fait} de {n} {n|canal seguido|canais seguidos}…",
			compteChaines: "{n} {n|canal seguido|canais seguidos}, {m} com arquivo",
			compteBorne: "{n} {n|canal seguido|canais seguidos} (os mais recentes de {total}), {m} com arquivo",
			vosDernieres: "Os teus últimos vídeos",
			dernieresMot: "Últimos vídeos: {mot}",
			archivesMot: "Arquivo: {mot}",
			champArchives: "Playlist, streamer ou palavra dita",
			chercherDit: "Procurar “{mot}” no que é dito",
			lectureListe: "A ler a lista completa dos teus canais seguidos…",
			listeReprend: "lista incompleta, a leitura vai continuar sozinha.",
			listeIncomplete: "a lista pode estar incompleta.",
			relireMaintenant: "Ler de novo agora",
			relireSuivies: "Ler de novo os meus canais seguidos",
			muettes: "{n} {n|canal não respondeu|canais não responderam}: {noms}.",
			videVideos: "Nenhum vídeo tem esse nome",
			videListes: "Nenhuma playlist tem esse nome",
			videTexte: "O Repère pode procurá-lo no que é dito, vídeo a vídeo.",
			chercherMot: "Procurar esta palavra no que é dito",
			illisibles: "Não é possível ler o arquivo",
			sansSuivie: "Ainda não se conhece nenhum canal seguido",
			sansSuivieTexte: "Inicia sessão na Twitch e deixa a barra lateral preencher-se: o arquivo dos teus canais seguidos vai aparecer aqui.",
			aucuneArchive: "Nenhum arquivo encontrado",
			aucuneTexte: "Nenhum dos teus canais seguidos menciona gravações no YouTube na página da Twitch. Podes adicionar um nas opções do Cowlor’s Sidebar, em “Arquivo do YouTube”.",
			nVideos: "{n} {n|vídeo|vídeos}",
			plusDeVideos: "mais de {n} {n|vídeo|vídeos}",
			nPlaylists: "{n} {n|playlist|playlists}",
			videosVues: "{fait}/{n} {n|vídeo visto|vídeos vistos}",
			majLe: "atualizada {quand}",
			majTete: "Atualizada {quand}",
			derniereTete: "Último vídeo {quand}",
			chaineInconnue: "Este canal da Twitch não existe",
			pageTwitch: "Página da Twitch de {nom}",
			followers: "{n} seguidores",
			regarderLive: "Ver o direto",
			voirChaine: "Ver o canal",
			navChaine: "Canal",
			navAccueil: "Início",
			navBio: "Sobre",
			navClips: "Clipes",
			navVideos: "Vídeos",
			navProgramme: "Horário",
			navChat: "Chat",
			champListe: "Uma palavra dita na playlist",
			champChaine: "Uma palavra dita neste arquivo",
			playlistNo: "Playlist {i}",
			chaineNo: "Canal {i}",
			attendue: "“{mot}” será procurado assim que a página estiver pronta…",
			sansVod: "Do canal principal, só são mostradas as gravações.",
			chercherVod: "Procurar o canal de gravações",
			listePartie: "Esta playlist já não existe",
			autresPlaylists: "Ver as outras playlists",
			toutLire: "Reproduzir tudo",
			ratees: "{n} {n|playlist não pôde ser lida|playlists não puderam ser lidas}.",
			sansArchive: "Este canal do YouTube ainda não tem arquivo",
			sansLongue: "Nenhum vídeo com mais de três minutos.",
			archivesDe: "Arquivo de {nom}",
			accesTitre: "O arquivo do YouTube dos teus canais seguidos",
			accesTexte: "Esta página lê youtube.com a partir do teu navegador, sem a tua conta e sem servidor. O YouTube recebe os nomes dos canais que segues, para encontrar as gravações deles. O navegador pede-te autorização primeiro.",
			rechargerPage: "Recarregar a página",
			autoriserAcces: "Autorizar o acesso ao YouTube",
			pasSuivie: "Não segues {nom}",
			videoSansChaine: "Este vídeo não pertence a nenhum canal que sigas",
			limiteSuivies: "O arquivo limita-se aos canais que segues na Twitch. Nada é pedido ao YouTube para os outros.",
			voirChaineTwitch: "Ver o canal na Twitch",
			pageRatee: "Não foi possível mostrar esta página",
			imprevu: "Aconteceu algo inesperado.",
			afficherRepere: "Mostrar o Repère",
			vue: "Visto",
			toutVu: "Tudo visto",
			titreVu: "{titre}, já visto",
			titreToutVu: "{titre}, tudo visto",
			optionsPour: "Mais opções para {titre}",
			videosAvant: "Vídeos anteriores",
			videosApres: "Vídeos seguintes",
			video: "Vídeo",
			lecteur: "Leitor do YouTube",
			nonLue: "O YouTube não reproduz este vídeo aqui.",
			ouvrirLa: "Abrir no YouTube",
			archiveYT: "Arquivo do YouTube",
			videoYT: "Vídeo do YouTube",
			place: "vídeo {i} de {n}",
			ouvrirYT: "Abrir no YouTube",
			vueRetirer: "Visto: retirar a marca",
			retirerCoche: "Retirar a marca",
			marquerVue: "Marcar como visto",
			marquerNonVue: "Marcar como não visto",
			lienCopie: "Ligação copiada",
			partager: "Partilhar",
			plusOptions: "Mais opções",
			autresVideos: "Outros vídeos",
			memePlaylist: "Na mesma playlist",
			toutAfficher: "Ver tudo",
			copierLien: "Copiar a ligação",
			maListe: "A minha lista",
			aReprendre: "Continuar a ver",
			reste: "faltam {duree}",
			repriseOter: "Remover de “Continuar a ver”",
			plusTard: "Ver mais tarde",
			plusTardDe: "Ver mais tarde: {titre}",
			plusTardOter: "Remover de “Ver mais tarde”",
			depuisDebut: "Desde o início",
			titreCommence: "{titre}, {n}% visto",
			repriseA: "A reprodução continua em {t}, onde ficou.",
			jai: "Tenho",
			jaiTout: "todo o tempo",
			jaiAide: "Mostrar só os vídeos que cabem nesse tempo. De um vídeo já começado, conta o que falta ver.",
			rienTient: "Nenhum vídeo cabe em {duree}",
			surprends: "Surpreenda-me",
			surprendsAide: "Reproduz uma gravação que nunca viu, ao acaso entre os canais que segue.",
			surpriseRien: "Desta vez não foi encontrada nenhuma gravação nunca vista. Tente de novo: outros canais serão sorteados.",
			surpriseRienEn: "Desta vez não foi encontrada nenhuma gravação nunca vista com menos de {duree}. Tente de novo ou escolha mais tempo.",
			surpriseAutre: "Outra",
			momentGarder: "Guardar este momento",
			momentAide: "Guarda o que acabou de acontecer, com uma nota se quiser. Fica em “A minha lista”.",
			momentGarde: "Momento guardado em {t}",
			momentTot: "Começar antes",
			momentTard: "Começar depois",
			momentNote: "Uma nota, se quiser",
			momentOter: "Remover este momento",
			momentsGardes: "Momentos guardados",
			vosMots: "As tuas palavras",
			livesManques: "Lives que perdeste",
			livesManquesTexte: "Aconteceram na tua ausência, e o arquivo já está disponível.",
			liveDu: "Live de {jour}",
			manqueOter: "Remover desta lista",
			entreGuillemets: "“{mot}”",
			motsRien: "Por agora, nenhum arquivo novo as menciona. Quando isso acontecer, aparece um aviso em “Arquivo”.",
			motsOptions: "Abrir as opções",
			motPassages: "Todos os trechos ({n})",
			motOter: "Remover este aviso",
			motDit: "Mencionam “{mot}”",
			nouveau: "Novo",
			alertesN: "{n} {n|arquivo novo menciona|arquivos novos mencionam} uma das tuas palavras",
			archivesAlertes: "Arquivo, {n} {n|arquivo novo menciona|arquivos novos mencionam} uma das tuas palavras",
			pausesSauter: "Saltar as pausas",
			pausesAide: "Quando ninguém fala durante mais de meio minuto, a reprodução passa à voz seguinte. Vale para todos os vídeos.",
			pausesCompte: "{n} {n|pausa|pausas} para saltar neste vídeo, {duree} no total.",
			pausesAucune: "Nenhuma pausa longa neste vídeo.",
			pausesMusique: "Há muita música aqui: nada é saltado.",
			pausesMuette: "Este vídeo não tem legendas: não é possível encontrar as pausas.",
			pausesPanne: "Não foi possível ler as legendas.",
			doubleVoir: "Procurar este momento em {nom}",
			doubleAide: "Se um arquivo de {nom} mostrar a mesma cena, passa ao lado deste, no mesmo segundo.",
			doubleCherche: "A procurar nos arquivos de {nom}…",
			doubleAbsent: "Nenhum arquivo de {nom} mostra este momento.",
			doubleMuette: "Sem legendas neste vídeo, não é possível encontrar o mesmo momento noutro.",
			doubleNom: "Dois pontos de vista",
			doubleSon: "Som de",
			doubleCale: "Os dois vídeos avançam juntos.",
			doubleDehors: "Esta parte não está no arquivo de {nom}.",
			doubleRefus: "O YouTube não permite reproduzir aqui o vídeo de {nom}.",
			doubleOuvrir: "Abrir o arquivo de {nom}",
			doubleFermer: "Voltar a um só vídeo",
			pausePassee: "Pausa saltada: {duree}",
			pauseRevenir: "Voltar",
			listeOrdre: "Arraste um cartão para o mudar de sítio, ou use o menu “…” dele.",
			placerTete: "Colocar em primeiro",
			placerAvant: "Adiantar uma posição",
			placerApres: "Recuar uma posição",
			placeListe: "{titre}: {i} de {n}",
			oterVues: "Remover os vídeos vistos",
			suiteListe: "A seguir, na sua lista",
			listeVide: "A sua lista está vazia",
			listeVideTexte: "Um vídeo começado vem para aqui sozinho e continua de onde ficou. Para guardar um, passe o rato no cartão dele e clique no marcador. Os momentos que guarda durante um vídeo também vêm para aqui.",
			jeux: "Jogos",
			decouvrir: "Descobrir",
			fondsCompte: "Com base nos arquivos de {n} {n|canal|canais}.",
			fondsLoin: "Recuar mais no tempo",
			fondsLoinAide: "Lê até duzentos vídeos mais antigos por canal",
			jeuCompte: "{n} {n|vídeo|vídeos} · {m} {m|canal|canais}",
			tousJeux: "Todos os jogos",
			triJeu: "Nome do jogo",
			jeuMuet: "O Twitch não respondeu: podem faltar alguns jogos.",
			jeuxRien: "Nenhum jogo reconhecido",
			jeuxRienTexte: "Um jogo ganha a sua fila assim que dois vídeos têm o nome dele no título.",
			jeuVideos: "Todos os vídeos de {jeu}",
			ceJour: "Neste dia",
			ceJourTexte: "O que os teus canais publicaram por volta de {jour} em anos anteriores.",
			jourRien: "Nada por volta desta data nos arquivos lidos.",
			jourPlus: "Ver os anos anteriores",
			duos: "Duplas",
			duosTexte: "Os vídeos cujo título refere outro canal que segues.",
			duosRien: "Nenhum título refere outro canal que segues.",
			duosTous: "Todas",
			duosN: "{n} {n|dupla|duplas}",
			avec: "com {noms}",
			pasSaChaine: "Não é o canal certo",
			partenaire: "Parceiro verificado",
			pasDAutre: "O YouTube não encontra outro.",
			aucuneChaine: "O YouTube não encontra nenhum canal com esse nome.",
			adresseYT: "Endereço do YouTube",
			ouCollez: "Ou cola o endereço do canal ou de uma playlist",
			ajouter: "Adicionar",
			rechercheYT: "A procurar no YouTube…",
			choisissez: "Escolhe o canal de gravações ou cola o endereço dele.",
			sansRediff: "Na sua página da Twitch, {nom} não menciona nenhum canal próprio do YouTube com playlist “VOD”, “rediff” ou “replay”, ou com diretos anteriores. A pesquisa no YouTube também não encontrou nenhum.",
			sansLien: "{nom} não indica nenhuma ligação do YouTube na página da Twitch, e nenhum canal encontrado aponta para ela.",
			chercherYT: "Procurar no YouTube",
			bonneChaine: "É o canal certo?",
			sansAccord: "Nada é adicionado sem a tua autorização.",
			voir: "Ver",
			cestElle: "É este",
			repereNom: "Repère: procurar uma palavra dita",
			reduire: "Recolher o Repère",
			fermerRepere: "Fechar o Repère",
			repereDit: "Encontra uma palavra dita no arquivo e vai direto ao momento em que é dita.",
			videosPage: "{n} {n|vídeo|vídeos} da página",
			playlistsPage: "{n} {n|playlist|playlists} da página",
			rienFouiller: "Nada onde procurar",
			rienTexte: "A página ainda não mostra nenhum arquivo, ou o YouTube não respondeu.",
			listesCoupees: "{n} {n|playlist não pôde ser lida|playlists não puderam ser lidas} por inteiro.",
			videosPlus: "Mais {n} {n|vídeo|vídeos} na página.",
			playlistsPlus: "Mais {n} {n|playlist|playlists} na página.",
			chercherAussi: "Procurar também aí",
			ecrivez: "Escreve uma palavra: o Repère encontra o momento em que é dita.",
			bulleTexte: "Encontra as gravações no YouTube dos canais que segues, sem sair da Twitch. Para as encontrar, os nomes desses canais são enviados ao YouTube. O navegador vai pedir-te acesso a youtube.com.",
			coupee: "A extensão acabou de ser atualizada. Recarrega esta página para continuar.",
			desactivees: "O arquivo está desativado. Para o ativar mais tarde: esta roda dentada e depois Opções.",
			bulleTitre: "O teu arquivo do YouTube",
			autoriser: "Autorizar",
			nonMerci: "Não, obrigado",
			fermer: "Fechar",
			bulleNouveau: "Novidade: o teu arquivo do YouTube",
			panneBlocked: "O YouTube acha esta rede demasiado ativa e pede para abrandar. Tenta de novo daqui a dez minutos.",
			panneOffline: "Não é possível aceder ao YouTube. Verifica a tua ligação.",
			panneMissing: "Esta página já não existe no YouTube, ou é privada.",
			panneFormat: "O YouTube mudou alguma coisa: a extensão já não consegue ler esta página.",
			panneRetry: "O YouTube não respondeu. Tenta de novo daqui a pouco.",
			dejaVue: "já visto",
			dernieresArchives: "Últimos arquivos",
			moins: "Menos arquivos",
			plus: "Mais arquivos",
			pasAdresse: "Não é o endereço de um canal ou de uma playlist do YouTube.",
			adresseInconnue: "O YouTube não conhece este endereço.",
			detailListe: "playlist, {videos}",
			detailListeMaj: "playlist, {videos}, atualizada {quand}",
			detailListeVide: "playlist sem arquivos",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "nenhuma playlist",
			derniereVideo: "último vídeo {quand}",
			sansRecente: "nenhum arquivo recente",
			plusSuivie: "já não segues este canal",
			playlistsRediff: "{n} {n|playlist|playlists} de gravações",
			rediffDirects: "gravações dos diretos",
			twitchInconnue: "Nenhum canal da Twitch tem esse nome.",
			pasSuivieNom: "Não segues {nom} na Twitch: o arquivo limita-se aos canais que segues.",
			scopeVideo: "Vídeo",
			scopePlaylist: "Playlist",
			scopeChannel: "Canal",
			scopes: "Onde procurar",
			placeholderWord: "Uma palavra, várias ou \"uma expressão\"",
			placeholderMeaning: "Um assunto, com as tuas palavras",
			clear: "Limpar",
			optWhole: "Palavra inteira",
			optWholeHelp: "Ignora palavras mais longas: “sol” já não encontra “soldado”.",
			optFuzzy: "Ouvido tolerante",
			optFuzzyHelp: "Aceita também grafias que soam quase iguais: útil para nomes próprios, muitas vezes mal escritos pelas legendas automáticas.",
			optTranslate: "Traduzir",
			optTranslateHelp: "Procura também a tradução das tuas palavras no idioma do vídeo.",
			optMeaning: "Por sentido",
			optMeaningHelp: "Procura um assunto mesmo que as palavras exatas não sejam ditas.",
			near: "Distância entre as palavras",
			nearSeconds: "menos de {s} s",
			nearAll: "o vídeo todo",
			heardAs: "Também ouvido como",
			refuse: "Deixar de procurar “{word}”",
			alsoSearching: "Expressões procuradas",
			relatedWords: "Ditas muitas vezes no mesmo momento",
			addWord: "Procurar também “{word}”",
			meaningNoAi: "A IA do Chrome não está disponível aqui: o Repère sugere as palavras ditas muitas vezes no mesmo momento.",
			meaningDownload: "A IA do Chrome tem de ser transferida uma vez (vários GB).",
			meaningBusy: "A procurar expressões parecidas…",
			download: "Transferir",
			downloading: "Transferência: {percent}%",
			translatedAs: "Traduzido para {lang}",
			translateDownload: "Traduzir para este idioma ({lang}) exige uma pequena transferência.",
			translateNone: "O Chrome não consegue traduzir para este idioma ({lang}) neste computador.",
			passages: "{n} {n|excerto|excertos}",
			inVideos: "em {n} {n|vídeo|vídeos}",
			noResult: "Nenhum excerto encontrado",
			noResultYet: "Nada por agora…",
			noResultTips: "Tenta uma só palavra, outra forma ou “Ouvido tolerante” para um nome próprio.",
			searching: "A procurar…",
			more: "Mostrar mais {n} {n|excerto|excertos}",
			moreVideos: "Mostrar mais {n} {n|vídeo|vídeos}",
			newTab: "Ctrl + clique: novo separador",
			copyLink: "Copiar a citação e a ligação",
			copied: "Copiado",
			reel: "Ouvir de seguida",
			reelStop: "Parar",
			reelNow: "Excerto {i} de {n}",
			previous: "Excerto anterior",
			next: "Excerto seguinte",
			suggestions: "Palavras marcantes",
			suggestionsHint: "As palavras que mais aparecem aqui",
			listing: "A listar os vídeos… {n}",
			readProgress: "{done} / {total} vídeos lidos",
			readAll: "{n} {n|vídeo lido|vídeos lidos}",
			withoutCaptions: "{n} sem legendas",
			failedCount: "{n} {n|falha|falhas}",
			retry: "Tentar de novo",
			pause: "Pausa",
			resume: "Retomar",
			readMore: "Ler mais {n} vídeos",
			readingCaptions: "A ler as legendas…",
			reload: "Ler as legendas de novo",
			noCaptions: "Este vídeo não tem legendas",
			noCaptionsHelp: "O Repère lê as legendas: sem elas, não encontra nada. Um vídeo recente pode recebê-las mais tarde.",
			errorOffline: "Não é possível aceder ao YouTube. Verifica a ligação e tenta de novo.",
			errorBlocked: "O YouTube pede para abrandar. Espera alguns minutos e retoma: nada do que foi lido se perde.",
			errorMissing: "Não encontrado ou privado: o Repère só lê o que é público.",
			errorFormat: "O YouTube mudou a forma de fornecer as legendas. É necessária uma atualização da extensão.",
			errorRetry: "O YouTube não respondeu corretamente. Tenta de novo."
		},
		ru: {
			archives: "Архив",
			vosArchives: "Ваш архив",
			playlists: "Плейлисты",
			dernieresVideos: "Последние видео",
			favoris: "Любимые каналы",
			triVisites: "Чаще всего смотрю",
			triAbonnements: "Сначала подписки",
			abonne: "Подписка",
			favorisVide: "Любимых каналов пока нет",
			favorisVideTexte: "Проведите не меньше пяти минут на странице отслеживаемого канала: он появится здесь, самый просматриваемый — сверху. Платные подписки добавляются сами, но пока ни одна не известна.",
			favorisSans: "У любимых каналов нет архивов",
			favorisSansTexte: "Ни у каналов, которые вы смотрите, ни у каналов с вашей подпиской нет записей трансляций на YouTube.",
			toutesVideos: "Все видео",
			directs: "Записи прямых эфиров",
			chaineYoutube: "Канал YouTube",
			trierPar: "Сортировать",
			triDate: "По последнему видео",
			triNom: "По имени стримера",
			triNombre: "По числу видео",
			filtrerPar: "Фильтровать",
			toucheEntree: "Ввод",
			chercheChaines: "Поиск каналов YouTube: {fait} из {n} {n|отслеживаемого канала|отслеживаемых каналов|отслеживаемых каналов}…",
			compteChaines: "{n} {n|отслеживаемый канал|отслеживаемых канала|отслеживаемых каналов}, с архивом: {m}",
			compteBorne: "{n} {n|отслеживаемый канал|отслеживаемых канала|отслеживаемых каналов} (самые недавние из {total}), с архивом: {m}",
			vosDernieres: "Ваши последние видео",
			dernieresMot: "Последние видео: {mot}",
			archivesMot: "Архив: {mot}",
			champArchives: "Плейлист, стример или произнесённое слово",
			chercherDit: "Искать «{mot}» в том, что говорят",
			lectureListe: "Чтение полного списка отслеживаемых каналов…",
			listeReprend: "список неполный, чтение продолжится само.",
			listeIncomplete: "список может быть неполным.",
			relireMaintenant: "Перечитать сейчас",
			relireSuivies: "Перечитать мои отслеживаемые каналы",
			muettes: "{n} {n|канал не ответил|канала не ответили|каналов не ответили}: {noms}.",
			videVideos: "Нет видео с таким названием",
			videListes: "Нет плейлиста с таким названием",
			videTexte: "Repère может поискать это в том, что говорят, видео за видео.",
			chercherMot: "Искать это слово в том, что говорят",
			illisibles: "Не удаётся прочитать архив",
			sansSuivie: "Пока не известен ни один отслеживаемый канал",
			sansSuivieTexte: "Войдите в Twitch и дайте боковой панели заполниться: здесь появится архив отслеживаемых каналов.",
			aucuneArchive: "Архив не найден",
			aucuneTexte: "Ни один из отслеживаемых каналов не указывает записи на YouTube на своей странице Twitch. Канал можно добавить в параметрах Cowlor’s Sidebar, в разделе «Архив YouTube».",
			nVideos: "{n} видео",
			plusDeVideos: "больше {n} видео",
			nPlaylists: "{n} {n|плейлист|плейлиста|плейлистов}",
			videosVues: "Просмотрено видео: {fait}/{n}",
			majLe: "обновлён {quand}",
			majTete: "Обновлён {quand}",
			derniereTete: "Последнее видео {quand}",
			chaineInconnue: "Такого канала Twitch нет",
			pageTwitch: "Страница Twitch: {nom}",
			followers: "Подписчиков: {n}",
			regarderLive: "Смотреть эфир",
			voirChaine: "Открыть канал",
			navChaine: "Канал",
			navAccueil: "Главная",
			navBio: "О канале",
			navClips: "Клипы",
			navVideos: "Видео",
			navProgramme: "Расписание",
			navChat: "Чат",
			champListe: "Слово, произнесённое в плейлисте",
			champChaine: "Слово, произнесённое в этом архиве",
			playlistNo: "Плейлист {i}",
			chaineNo: "Канал {i}",
			attendue: "Поиск «{mot}» начнётся, как только страница будет готова…",
			sansVod: "С основного канала показаны только записи эфиров.",
			chercherVod: "Найти канал с записями",
			listePartie: "Этого плейлиста больше нет",
			autresPlaylists: "Другие плейлисты",
			toutLire: "Воспроизвести все",
			ratees: "Не удалось прочитать {n} {n|плейлист|плейлиста|плейлистов}.",
			sansArchive: "На этом канале YouTube пока нет архива",
			sansLongue: "Нет видео длиннее трёх минут.",
			archivesDe: "Архив: {nom}",
			accesTitre: "Архив YouTube отслеживаемых каналов",
			accesTexte: "Эта страница читает youtube.com из вашего браузера, без вашего аккаунта и без сервера. YouTube получает названия отслеживаемых вами каналов, чтобы найти их записи. Сначала браузер спросит ваше согласие.",
			rechargerPage: "Перезагрузить страницу",
			autoriserAcces: "Разрешить доступ к YouTube",
			pasSuivie: "Вы не отслеживаете {nom}",
			videoSansChaine: "Это видео не связано ни с одним отслеживаемым каналом",
			limiteSuivies: "Архив ограничен каналами, которые вы отслеживаете на Twitch. Об остальных YouTube не запрашивается.",
			voirChaineTwitch: "Открыть канал на Twitch",
			pageRatee: "Не удалось показать эту страницу",
			imprevu: "Произошло что-то непредвиденное.",
			afficherRepere: "Показать Repère",
			vue: "Просмотрено",
			toutVu: "Всё просмотрено",
			titreVu: "{titre}, уже просмотрено",
			titreToutVu: "{titre}, всё просмотрено",
			optionsPour: "Другие действия: {titre}",
			videosAvant: "Предыдущие видео",
			videosApres: "Следующие видео",
			video: "Видео",
			lecteur: "Плеер YouTube",
			nonLue: "YouTube не воспроизводит это видео здесь.",
			ouvrirLa: "Открыть его на YouTube",
			archiveYT: "Архив YouTube",
			videoYT: "Видео YouTube",
			place: "видео {i} из {n}",
			ouvrirYT: "Открыть на YouTube",
			vueRetirer: "Просмотрено: снять отметку",
			retirerCoche: "Снять отметку",
			marquerVue: "Отметить как просмотренное",
			marquerNonVue: "Отметить как непросмотренное",
			lienCopie: "Ссылка скопирована",
			partager: "Поделиться",
			plusOptions: "Другие действия",
			autresVideos: "Другие видео",
			memePlaylist: "В том же плейлисте",
			toutAfficher: "Показать все",
			copierLien: "Копировать ссылку",
			maListe: "Мой список",
			aReprendre: "Продолжить просмотр",
			reste: "осталось {duree}",
			repriseOter: "Убрать из «Продолжить просмотр»",
			plusTard: "Посмотреть позже",
			plusTardDe: "Посмотреть позже: {titre}",
			plusTardOter: "Убрать из «Посмотреть позже»",
			depuisDebut: "С начала",
			titreCommence: "{titre}, просмотрено {n} %",
			repriseA: "Воспроизведение продолжится с {t}, где вы остановились.",
			jai: "У меня есть",
			jaiTout: "сколько угодно времени",
			jaiAide: "Показать только видео, которые укладываются в это время. У начатого видео считается оставшаяся часть.",
			rienTient: "Ни одно видео не укладывается в {duree}",
			surprends: "Удиви меня",
			surprendsAide: "Запускает запись, которую вы ещё не видели, случайно из отслеживаемых каналов.",
			surpriseRien: "На этот раз непросмотренных записей не нашлось. Попробуйте ещё раз: выпадут другие каналы.",
			surpriseRienEn: "На этот раз не нашлось непросмотренной записи короче {duree}. Попробуйте ещё раз или выберите больше времени.",
			surpriseAutre: "Другую",
			momentGarder: "Сохранить момент",
			momentAide: "Сохраняет то, что только что произошло, с заметкой при желании. Всё это — на вкладке «Мой список».",
			momentGarde: "Момент сохранён: {t}",
			momentTot: "Начать раньше",
			momentTard: "Начать позже",
			momentNote: "Заметка, если хотите",
			momentOter: "Удалить момент",
			momentsGardes: "Сохранённые моменты",
			vosMots: "Ваши слова",
			livesManques: "Пропущенные стримы",
			livesManquesTexte: "Они прошли в ваше отсутствие, и их архив уже доступен.",
			liveDu: "Стрим {jour}",
			manqueOter: "Убрать из этого списка",
			entreGuillemets: "«{mot}»",
			motsRien: "Пока ни в одной новой записи их не произнесли. Как только это случится, у кнопки «Архив» появится значок.",
			motsOptions: "Открыть настройки",
			motPassages: "Все фрагменты ({n})",
			motOter: "Убрать это оповещение",
			motDit: "Здесь произносят «{mot}»",
			nouveau: "Новое",
			alertesN: "Новых записей с вашим словом: {n}",
			archivesAlertes: "Архив, новых записей с вашим словом: {n}",
			pausesSauter: "Пропускать паузы",
			pausesAide: "Если больше полуминуты никто не говорит, воспроизведение переходит к следующей реплике. Действует для всех видео.",
			pausesCompte: "Пауз для пропуска в этом видео: {n}, всего {duree}.",
			pausesAucune: "В этом видео нет долгих пауз.",
			pausesMusique: "Здесь много музыки: ничего не пропускается.",
			pausesMuette: "У этого видео нет субтитров: паузы найти нельзя.",
			pausesPanne: "Не удалось прочитать субтитры.",
			doubleVoir: "Найти этот момент у {nom}",
			doubleAide: "Если в архиве {nom} есть та же сцена, она идёт рядом с этой, секунда в секунду.",
			doubleCherche: "Поиск в архиве {nom}…",
			doubleAbsent: "Ни в одном архиве {nom} нет этого момента.",
			doubleMuette: "Без субтитров в этом видео тот же момент в другом не найти.",
			doubleNom: "Две точки зрения",
			doubleSon: "Звук",
			doubleCale: "Оба видео идут вместе.",
			doubleDehors: "Этого фрагмента нет в архиве {nom}.",
			doubleRefus: "YouTube не позволяет воспроизвести видео {nom} здесь.",
			doubleOuvrir: "Открыть архив {nom}",
			doubleFermer: "Вернуться к одному видео",
			pausePassee: "Пауза пропущена: {duree}",
			pauseRevenir: "Вернуться",
			listeOrdre: "Перетащите карточку, чтобы переместить её, или откройте её меню «…».",
			placerTete: "Поставить первым",
			placerAvant: "На место раньше",
			placerApres: "На место позже",
			placeListe: "{titre}: {i} из {n}",
			oterVues: "Убрать просмотренные видео",
			suiteListe: "Далее в вашем списке",
			listeVide: "Ваш список пуст",
			listeVideTexte: "Начатое видео попадает сюда само и продолжается с того места, где вы остановились. Чтобы отложить видео, наведите курсор на карточку и нажмите на закладку. Сюда же попадают моменты, которые вы сохраняете во время просмотра.",
			jeux: "Игры",
			decouvrir: "Обзор",
			fondsCompte: "По архивам {n} {n|канала|каналов|каналов}.",
			fondsLoin: "Заглянуть дальше в прошлое",
			fondsLoinAide: "Читает до двухсот более старых видео на канал",
			jeuCompte: "{n} видео · {m} {m|канал|канала|каналов}",
			tousJeux: "Все игры",
			triJeu: "По названию игры",
			jeuMuet: "Twitch не ответил: некоторых игр может не хватать.",
			jeuxRien: "Ни одна игра не распознана",
			jeuxRienTexte: "У игры появляется свой ряд, как только её название есть в заголовках двух видео.",
			jeuVideos: "Все видео по игре {jeu}",
			ceJour: "В этот день",
			ceJourTexte: "Что ваши каналы публиковали в прошлые годы около {jour}.",
			jourRien: "В прочитанных архивах нет ничего около этой даты.",
			jourPlus: "Показать более ранние годы",
			duos: "Дуэты",
			duosTexte: "Видео, в названии которых упомянут другой отслеживаемый вами канал.",
			duosRien: "Ни в одном названии нет другого отслеживаемого вами канала.",
			duosTous: "Все",
			duosN: "{n} {n|дуэт|дуэта|дуэтов}",
			avec: "вместе с {noms}",
			pasSaChaine: "Это не тот канал",
			partenaire: "Подтверждённый партнёр",
			pasDAutre: "YouTube не находит другого.",
			aucuneChaine: "YouTube не находит канала с таким именем.",
			adresseYT: "Адрес YouTube",
			ouCollez: "Или вставьте адрес канала либо плейлиста",
			ajouter: "Добавить",
			rechercheYT: "Поиск на YouTube…",
			choisissez: "Выберите канал с записями или вставьте его адрес.",
			sansRediff: "На своей странице Twitch {nom} не указывает собственного канала YouTube с плейлистом «VOD», «rediff» или «replay» либо с прошедшими эфирами. Поиск на YouTube тоже ничего не нашёл.",
			sansLien: "{nom} не указывает ссылку на YouTube на своей странице Twitch, и ни один найденный канал на неё не ссылается.",
			chercherYT: "Искать на YouTube",
			bonneChaine: "Это тот самый канал?",
			sansAccord: "Без вашего согласия ничего не добавляется.",
			voir: "Открыть",
			cestElle: "Это он",
			repereNom: "Repère: поиск произнесённого слова",
			reduire: "Свернуть Repère",
			fermerRepere: "Закрыть Repère",
			repereDit: "Найдите слово, произнесённое в архиве, и перейдите прямо к этому моменту.",
			videosPage: "{n} видео на странице",
			playlistsPage: "{n} {n|плейлист|плейлиста|плейлистов} на странице",
			rienFouiller: "Искать негде",
			rienTexte: "На странице пока нет архива, или YouTube не ответил.",
			listesCoupees: "Не удалось прочитать целиком {n} {n|плейлист|плейлиста|плейлистов}.",
			videosPlus: "Ещё {n} видео на странице.",
			playlistsPlus: "Ещё {n} {n|плейлист|плейлиста|плейлистов} на странице.",
			chercherAussi: "Искать и в них",
			ecrivez: "Введите слово: Repère найдёт момент, когда его произносят.",
			bulleTexte: "Находите записи на YouTube отслеживаемых каналов, не покидая Twitch. Чтобы их найти, названия этих каналов отправляются на YouTube. Браузер спросит о доступе к youtube.com.",
			coupee: "Расширение только что обновилось. Перезагрузите эту страницу, чтобы продолжить.",
			desactivees: "Архив выключен. Чтобы включить его позже: эта шестерёнка, затем «Параметры».",
			bulleTitre: "Ваш архив YouTube",
			autoriser: "Разрешить",
			nonMerci: "Нет, спасибо",
			fermer: "Закрыть",
			bulleNouveau: "Новое: ваш архив YouTube",
			panneBlocked: "YouTube считает эту сеть слишком активной и просит притормозить. Попробуйте снова через десять минут.",
			panneOffline: "YouTube недоступен. Проверьте соединение.",
			panneMissing: "Этой страницы больше нет на YouTube, или она закрыта.",
			panneFormat: "YouTube что-то изменил: расширение больше не может прочитать эту страницу.",
			panneRetry: "YouTube не ответил. Попробуйте снова чуть позже.",
			dejaVue: "уже просмотрено",
			dernieresArchives: "Последнее в архиве",
			moins: "Меньше из архива",
			plus: "Больше из архива",
			pasAdresse: "Это не адрес канала или плейлиста YouTube.",
			adresseInconnue: "YouTube не знает этого адреса.",
			detailListe: "плейлист, {videos}",
			detailListeMaj: "плейлист, {videos}, обновлён {quand}",
			detailListeVide: "плейлист без записей",
			detailChaine: "{listes}, {derniere}",
			aucunePlaylist: "нет плейлистов",
			derniereVideo: "последнее видео {quand}",
			sansRecente: "нет недавних записей",
			plusSuivie: "вы больше не отслеживаете этот канал",
			playlistsRediff: "{n} {n|плейлист|плейлиста|плейлистов} с записями",
			rediffDirects: "записи прямых эфиров",
			twitchInconnue: "Нет канала Twitch с таким именем.",
			pasSuivieNom: "Вы не отслеживаете {nom} на Twitch: архив ограничен отслеживаемыми каналами.",
			scopeVideo: "Видео",
			scopePlaylist: "Плейлист",
			scopeChannel: "Канал",
			scopes: "Где искать",
			placeholderWord: "Слово, несколько слов или «выражение»",
			placeholderMeaning: "Тема, своими словами",
			clear: "Очистить",
			optWhole: "Слово целиком",
			optWholeHelp: "Пропускает более длинные слова: «кот» больше не находит «который».",
			optFuzzy: "Нестрогий слух",
			optFuzzyHelp: "Принимает и написания, которые звучат почти так же: полезно для имён, которые автоматические субтитры часто искажают.",
			optTranslate: "Переводить",
			optTranslateHelp: "Ищет и перевод ваших слов на язык видео.",
			optMeaning: "По смыслу",
			optMeaningHelp: "Ищет тему, даже если точные слова не звучат.",
			near: "Расстояние между словами",
			nearSeconds: "меньше {s} с",
			nearAll: "всё видео",
			heardAs: "Также слышится как",
			refuse: "Больше не искать «{word}»",
			alsoSearching: "Искомые выражения",
			relatedWords: "Часто звучат в тот же момент",
			addWord: "Искать также «{word}»",
			meaningNoAi: "ИИ браузера Chrome здесь недоступен: Repère предлагает слова, которые часто звучат в тот же момент.",
			meaningDownload: "ИИ браузера Chrome нужно один раз скачать (несколько ГБ).",
			meaningBusy: "Поиск близких выражений…",
			download: "Скачать",
			downloading: "Загрузка: {percent}%",
			translatedAs: "Перевод на: {lang}",
			translateDownload: "Для перевода на этот язык ({lang}) нужна небольшая загрузка.",
			translateNone: "Chrome не может переводить на этот язык ({lang}) на этом компьютере.",
			passages: "{n} {n|фрагмент|фрагмента|фрагментов}",
			inVideos: "в {n} видео",
			noResult: "Фрагменты не найдены",
			noResultYet: "Пока ничего…",
			noResultTips: "Попробуйте одно слово, другую форму или «Нестрогий слух» для имени.",
			searching: "Поиск…",
			more: "Показать ещё {n} {n|фрагмент|фрагмента|фрагментов}",
			moreVideos: "Показать ещё {n} видео",
			newTab: "Ctrl + щелчок: новая вкладка",
			copyLink: "Копировать цитату и ссылку",
			copied: "Скопировано",
			reel: "Слушать подряд",
			reelStop: "Остановить",
			reelNow: "Фрагмент {i} из {n}",
			previous: "Предыдущий фрагмент",
			next: "Следующий фрагмент",
			suggestions: "Заметные слова",
			suggestionsHint: "Слова, которые звучат здесь чаще всего",
			listing: "Составление списка видео… {n}",
			readProgress: "Прочитано видео: {done} / {total}",
			readAll: "Прочитано видео: {n}",
			withoutCaptions: "без субтитров: {n}",
			failedCount: "не удалось: {n}",
			retry: "Повторить",
			pause: "Пауза",
			resume: "Продолжить",
			readMore: "Прочитать ещё {n} видео",
			readingCaptions: "Чтение субтитров…",
			reload: "Перечитать субтитры",
			noCaptions: "У этого видео нет субтитров",
			noCaptionsHelp: "Repère читает субтитры: без них он ничего не найдёт. У нового видео они могут появиться позже.",
			errorOffline: "YouTube недоступен. Проверьте соединение и повторите.",
			errorBlocked: "YouTube просит притормозить. Подождите несколько минут и продолжите: прочитанное не теряется.",
			errorMissing: "Не найдено или закрыто: Repère читает только то, что открыто для всех.",
			errorFormat: "YouTube изменил способ выдачи субтитров. Нужно обновление расширения.",
			errorRetry: "YouTube не ответил как следует. Повторите попытку."
		},
		zh_CN: {
			archives: "存档",
			vosArchives: "你的存档",
			playlists: "播放列表",
			dernieresVideos: "最新视频",
			favoris: "最喜爱的频道",
			triVisites: "最常观看",
			triAbonnements: "订阅优先",
			abonne: "已订阅",
			favorisVide: "还没有最喜爱的频道",
			favorisVideTexte: "在你关注的频道页面停留至少五分钟，它就会出现在这里，最常观看的排在最上面。你订阅的频道会自动加入，但目前还没有找到。",
			favorisSans: "最喜爱的频道没有存档",
			favorisSansTexte: "你观看的频道和订阅的频道在 YouTube 上都没有往期直播。",
			toutesVideos: "全部视频",
			directs: "往期直播",
			chaineYoutube: "YouTube 频道",
			trierPar: "排序方式",
			triDate: "最近添加的视频",
			triNom: "主播名称",
			triNombre: "视频数量",
			filtrerPar: "筛选",
			toucheEntree: "回车",
			chercheChaines: "正在查找 YouTube 频道：{n} 个关注的频道中已完成 {fait} 个…",
			compteChaines: "{n} 个关注的频道，其中 {m} 个有存档",
			compteBorne: "{n} 个关注的频道（{total} 个中最近的），其中 {m} 个有存档",
			vosDernieres: "你的最新视频",
			dernieresMot: "最新视频：{mot}",
			archivesMot: "存档：{mot}",
			champArchives: "播放列表、主播或说过的词",
			chercherDit: "在说过的内容中搜索“{mot}”",
			lectureListe: "正在读取你关注的完整频道列表…",
			listeReprend: "列表不完整，读取会自动继续。",
			listeIncomplete: "列表可能不完整。",
			relireMaintenant: "立即重新读取",
			relireSuivies: "重新读取我关注的频道",
			muettes: "{n} 个频道没有响应：{noms}。",
			videVideos: "没有这个名称的视频",
			videListes: "没有这个名称的播放列表",
			videTexte: "Repère 可以逐个视频在说过的内容中查找。",
			chercherMot: "在说过的内容中搜索这个词",
			illisibles: "无法读取存档",
			sansSuivie: "还没有已知的关注频道",
			sansSuivieTexte: "请登录 Twitch 并等侧边栏加载完毕：你关注的频道的存档会显示在这里。",
			aucuneArchive: "未找到存档",
			aucuneTexte: "你关注的频道都没有在 Twitch 页面上注明 YouTube 回放。你可以在 Cowlor’s Sidebar 选项的“YouTube 存档”中添加。",
			nVideos: "{n} 个视频",
			plusDeVideos: "超过 {n} 个视频",
			nPlaylists: "{n} 个播放列表",
			videosVues: "已看 {fait}/{n} 个视频",
			majLe: "{quand}更新",
			majTete: "{quand}更新",
			derniereTete: "最新视频：{quand}",
			chaineInconnue: "此 Twitch 频道不存在",
			pageTwitch: "{nom} 的 Twitch 页面",
			followers: "{n} 位关注者",
			regarderLive: "观看直播",
			voirChaine: "查看频道",
			navChaine: "频道",
			navAccueil: "主页",
			navBio: "关于",
			navClips: "剪辑",
			navVideos: "视频",
			navProgramme: "时间表",
			navChat: "聊天",
			champListe: "播放列表中说过的词",
			champChaine: "这些存档中说过的词",
			playlistNo: "播放列表 {i}",
			chaineNo: "频道 {i}",
			attendue: "页面就绪后将立即搜索“{mot}”…",
			sansVod: "对于主频道，只显示直播回放。",
			chercherVod: "查找其回放频道",
			listePartie: "此播放列表已不存在",
			autresPlaylists: "查看其他播放列表",
			toutLire: "全部播放",
			ratees: "{n} 个播放列表无法读取。",
			sansArchive: "此 YouTube 频道还没有存档",
			sansLongue: "没有超过三分钟的视频。",
			archivesDe: "{nom} 的存档",
			accesTitre: "你关注的频道的 YouTube 存档",
			accesTexte: "此页面从你的浏览器读取 youtube.com，不使用你的账号，也不经过服务器。YouTube 会收到你关注的频道的名称，用于查找它们的回放。浏览器会先征求你的同意。",
			rechargerPage: "重新加载页面",
			autoriserAcces: "允许访问 YouTube",
			pasSuivie: "你没有关注 {nom}",
			videoSansChaine: "此视频不属于你关注的任何频道",
			limiteSuivies: "存档仅限于你在 Twitch 上关注的频道。对于其他频道，不会向 YouTube 请求任何内容。",
			voirChaineTwitch: "查看其 Twitch 频道",
			pageRatee: "无法显示此页面",
			imprevu: "发生了意外情况。",
			afficherRepere: "显示 Repère",
			vue: "已看",
			toutVu: "全部已看",
			titreVu: "{titre}，已看过",
			titreToutVu: "{titre}，全部已看",
			optionsPour: "{titre} 的更多选项",
			videosAvant: "上一组视频",
			videosApres: "下一组视频",
			video: "视频",
			lecteur: "YouTube 播放器",
			nonLue: "YouTube 无法在此播放该视频。",
			ouvrirLa: "在 YouTube 上打开",
			archiveYT: "YouTube 存档",
			videoYT: "YouTube 视频",
			place: "第 {i} 个视频，共 {n} 个",
			ouvrirYT: "在 YouTube 上打开",
			vueRetirer: "已看：移除标记",
			retirerCoche: "移除标记",
			marquerVue: "标记为已看",
			marquerNonVue: "标记为未看",
			lienCopie: "链接已复制",
			partager: "分享",
			plusOptions: "更多选项",
			autresVideos: "其他视频",
			memePlaylist: "同一播放列表",
			toutAfficher: "显示全部",
			copierLien: "复制链接",
			maListe: "我的列表",
			aReprendre: "继续观看",
			reste: "剩余 {duree}",
			repriseOter: "从“继续观看”中移除",
			plusTard: "稍后观看",
			plusTardDe: "稍后观看：{titre}",
			plusTardOter: "从“稍后观看”中移除",
			depuisDebut: "从头播放",
			titreCommence: "{titre}，已看 {n}%",
			repriseA: "从上次停下的 {t} 继续播放。",
			jai: "我有",
			jaiTout: "充足的时间",
			jaiAide: "只显示能在这段时间内看完的视频。已开始的视频只计算剩余部分。",
			rienTient: "没有能在 {duree} 内看完的视频",
			surprends: "随便看看",
			surprendsAide: "从你关注的频道中随机播放一个你没看过的存档。",
			surpriseRien: "这次没有找到没看过的存档。再试一次，会抽到其他频道。",
			surpriseRienEn: "这次没有找到 {duree} 以内没看过的存档。再试一次，或选择更长的时间。",
			surpriseAutre: "换一个",
			momentGarder: "保存这一刻",
			momentAide: "保存刚刚发生的内容，还可以加上备注。可在“我的列表”中找到。",
			momentGarde: "已保存 {t} 处的时刻",
			momentTot: "提前开始",
			momentTard: "推迟开始",
			momentNote: "备注（可选）",
			momentOter: "移除这一刻",
			momentsGardes: "保存的时刻",
			vosMots: "你的词",
			livesManques: "你错过的直播",
			livesManquesTexte: "它们在你离开期间进行，存档已经上线。",
			liveDu: "{jour}的直播",
			manqueOter: "从此列表中移除",
			entreGuillemets: "“{mot}”",
			motsRien: "目前还没有新存档提到它们。一旦提到，“存档”上会出现标记。",
			motsOptions: "打开选项",
			motPassages: "所有片段（{n}）",
			motOter: "移除此提醒",
			motDit: "其中提到“{mot}”",
			nouveau: "新",
			alertesN: "{n} 个新存档提到了你的词",
			archivesAlertes: "存档，{n} 个新存档提到了你的词",
			pausesSauter: "跳过空档",
			pausesAide: "超过半分钟没有人说话时，会直接跳到下一段话。对所有视频都有效。",
			pausesCompte: "此视频中可跳过 {n} 处空档，共 {duree}。",
			pausesAucune: "此视频没有较长的空档。",
			pausesMusique: "这里音乐较多：不会跳过任何内容。",
			pausesMuette: "此视频没有字幕，无法找到空档。",
			pausesPanne: "无法读取字幕。",
			doubleVoir: "在 {nom} 那边找这一刻",
			doubleAide: "如果 {nom} 的存档里有同一场景，它会在旁边同步播放，精确到秒。",
			doubleCherche: "正在 {nom} 的存档里查找…",
			doubleAbsent: "{nom} 的存档里没有这一刻。",
			doubleMuette: "这个视频没有字幕，无法在别处找到同一刻。",
			doubleNom: "双视角",
			doubleSon: "声音",
			doubleCale: "两个视频同步播放。",
			doubleDehors: "{nom} 的存档里没有这一段。",
			doubleRefus: "YouTube 不允许在这里播放 {nom} 的视频。",
			doubleOuvrir: "打开 {nom} 的存档",
			doubleFermer: "回到单个视频",
			pausePassee: "已跳过 {duree}",
			pauseRevenir: "返回",
			listeOrdre: "拖动卡片即可调整顺序，也可以使用它的“…”菜单。",
			placerTete: "移到最前",
			placerAvant: "前移一位",
			placerApres: "后移一位",
			placeListe: "{titre}：第 {i} 个，共 {n} 个",
			oterVues: "移除已看视频",
			suiteListe: "列表中的下一个",
			listeVide: "你的列表是空的",
			listeVideTexte: "已开始的视频会自动出现在这里，并从你停下的地方继续。要收藏视频，请将鼠标移到卡片上并点击书签。观看视频时保存的时刻也会出现在这里。",
			jeux: "游戏",
			decouvrir: "发现",
			fondsCompte: "根据 {n} 个频道的存档。",
			fondsLoin: "继续往更早的时间找",
			fondsLoinAide: "每个频道最多再读取 200 个更早的视频",
			jeuCompte: "{n} 个视频 · {m} 个频道",
			tousJeux: "所有游戏",
			triJeu: "游戏名称",
			jeuMuet: "Twitch 没有响应：可能缺少部分游戏。",
			jeuxRien: "未识别到游戏",
			jeuxRienTexte: "只要有两个视频的标题包含某个游戏的名称，该游戏就会有自己的一行。",
			jeuVideos: "{jeu} 的所有视频",
			ceJour: "那年今日",
			ceJourTexte: "往年 {jour}前后，你的频道发布的视频。",
			jourRien: "已读取的存档中没有这个日期前后的视频。",
			jourPlus: "查看更早的年份",
			duos: "双人合作",
			duosTexte: "标题中提到你关注的另一个频道的视频。",
			duosRien: "没有标题提到你关注的其他频道。",
			duosTous: "全部",
			duosN: "{n} 组搭档",
			avec: "与 {noms} 合作",
			pasSaChaine: "这不是其频道",
			partenaire: "认证合作伙伴",
			pasDAutre: "YouTube 找不到其他频道。",
			aucuneChaine: "YouTube 找不到这个名称的频道。",
			adresseYT: "YouTube 地址",
			ouCollez: "或粘贴其频道或播放列表的地址",
			ajouter: "添加",
			rechercheYT: "正在 YouTube 上搜索…",
			choisissez: "请选择其回放频道，或粘贴其地址。",
			sansRediff: "{nom} 的 Twitch 页面上没有注明任何属于本人、且带有“VOD”“rediff”或“replay”播放列表或往期直播的 YouTube 频道。在 YouTube 上搜索也没有找到。",
			sansLien: "{nom} 的 Twitch 页面上没有 YouTube 链接，也没有找到链接到该页面的频道。",
			chercherYT: "在 YouTube 上搜索",
			bonneChaine: "是这个频道吗？",
			sansAccord: "未经你同意，不会添加任何内容。",
			voir: "查看",
			cestElle: "就是它",
			repereNom: "Repère：搜索说过的词",
			reduire: "收起 Repère",
			fermerRepere: "关闭 Repère",
			repereDit: "找到存档中说过的词，直接跳到说出它的那一刻。",
			videosPage: "此页面的 {n} 个视频",
			playlistsPage: "此页面的 {n} 个播放列表",
			rienFouiller: "没有可搜索的内容",
			rienTexte: "此页面还没有显示任何存档，或 YouTube 没有响应。",
			listesCoupees: "{n} 个播放列表未能完整读取。",
			videosPlus: "此页面还有 {n} 个视频。",
			playlistsPlus: "此页面还有 {n} 个播放列表。",
			chercherAussi: "也在其中搜索",
			ecrivez: "输入一个词：Repère 会找到说出它的那一刻。",
			bulleTexte: "无需离开 Twitch，即可找到你关注的频道的 YouTube 回放。为了找到它们，这些频道的名称会发送给 YouTube。浏览器会请求访问 youtube.com。",
			coupee: "扩展刚刚更新。请重新加载此页面以继续。",
			desactivees: "存档已关闭。以后要开启：点击此齿轮，然后打开“选项”。",
			bulleTitre: "你的 YouTube 存档",
			autoriser: "允许",
			nonMerci: "不用了",
			fermer: "关闭",
			bulleNouveau: "新功能：你的 YouTube 存档",
			panneBlocked: "YouTube 认为此网络过于活跃，要求放慢速度。请十分钟后再试。",
			panneOffline: "无法连接 YouTube。请检查网络连接。",
			panneMissing: "此页面在 YouTube 上已不存在，或已设为私享。",
			panneFormat: "YouTube 做了改动：扩展无法再读取此页面。",
			panneRetry: "YouTube 没有响应。请稍后再试。",
			dejaVue: "已看过",
			dernieresArchives: "最新存档",
			moins: "收起存档",
			plus: "更多存档",
			pasAdresse: "这不是 YouTube 频道或播放列表的地址。",
			adresseInconnue: "YouTube 找不到这个地址。",
			detailListe: "播放列表，{videos}",
			detailListeMaj: "播放列表，{videos}，{quand}更新",
			detailListeVide: "播放列表中没有存档",
			detailChaine: "{listes}，{derniere}",
			aucunePlaylist: "没有播放列表",
			derniereVideo: "最新视频：{quand}",
			sansRecente: "没有最近的存档",
			plusSuivie: "你已不再关注此频道",
			playlistsRediff: "{n} 个回放播放列表",
			rediffDirects: "其直播回放",
			twitchInconnue: "没有这个名称的 Twitch 频道。",
			pasSuivieNom: "你没有在 Twitch 上关注 {nom}：存档仅限于你关注的频道。",
			scopeVideo: "视频",
			scopePlaylist: "播放列表",
			scopeChannel: "频道",
			scopes: "搜索范围",
			placeholderWord: "一个词、多个词或“一个短语”",
			placeholderMeaning: "用你自己的话描述主题",
			clear: "清除",
			optWhole: "全词匹配",
			optWholeHelp: "忽略更长的词：“cat”不再匹配“category”。",
			optFuzzy: "宽松听写",
			optFuzzyHelp: "也接受发音几乎相同的写法：适合自动字幕经常写错的专有名词。",
			optTranslate: "翻译",
			optTranslateHelp: "同时搜索你的词在视频语言中的译文。",
			optMeaning: "按含义搜索",
			optMeaningHelp: "即使没有说出确切的词，也能找到相关主题。",
			near: "词与词的间隔",
			nearSeconds: "{s} 秒以内",
			nearAll: "整个视频",
			heardAs: "也听作",
			refuse: "不再搜索“{word}”",
			alsoSearching: "搜索的表达",
			relatedWords: "常在同一时刻说到",
			addWord: "同时搜索“{word}”",
			meaningNoAi: "此处无法使用 Chrome 的 AI：Repère 会推荐常在同一时刻说到的词。",
			meaningDownload: "Chrome 的 AI 需要下载一次（数 GB）。",
			meaningBusy: "正在查找相近的表达…",
			download: "下载",
			downloading: "下载中：{percent}%",
			translatedAs: "已翻译为{lang}",
			translateDownload: "翻译成此语言（{lang}）需要少量下载。",
			translateNone: "Chrome 无法在这台电脑上翻译成此语言（{lang}）。",
			passages: "{n} 处",
			inVideos: "在 {n} 个视频中",
			noResult: "未找到",
			noResultYet: "暂时没有…",
			noResultTips: "请尝试只用一个词、换一种形式，或对专有名词使用“宽松听写”。",
			searching: "正在搜索…",
			more: "再显示 {n} 处",
			moreVideos: "再显示 {n} 个视频",
			newTab: "Ctrl + 点击：新标签页",
			copyLink: "复制引文和链接",
			copied: "已复制",
			reel: "连续收听",
			reelStop: "停止",
			reelNow: "第 {i} 处，共 {n} 处",
			previous: "上一处",
			next: "下一处",
			suggestions: "突出的词",
			suggestionsHint: "这里最常出现的词",
			listing: "正在列出视频… {n}",
			readProgress: "已读取 {done} / {total} 个视频",
			readAll: "已读取 {n} 个视频",
			withoutCaptions: "{n} 个没有字幕",
			failedCount: "{n} 个失败",
			retry: "重试",
			pause: "暂停",
			resume: "继续",
			readMore: "再读取 {n} 个视频",
			readingCaptions: "正在读取字幕…",
			reload: "重新读取字幕",
			noCaptions: "此视频没有字幕",
			noCaptionsHelp: "Repère 读取的是字幕：没有字幕就什么也找不到。新视频可能稍后才会有字幕。",
			errorOffline: "无法连接 YouTube。请检查网络连接后重试。",
			errorBlocked: "YouTube 要求放慢速度。请等几分钟再继续：已读取的内容不会丢失。",
			errorMissing: "未找到或为私享内容：Repère 只读取公开内容。",
			errorFormat: "YouTube 改变了提供字幕的方式。需要更新扩展。",
			errorRetry: "YouTube 没有正确响应。请重试。"
		}
	};
	function langueDe(code) {
		const c = String(code ?? "").trim().toLowerCase().replace(/_/g, "-");
		if (/^zh-(?:tw|hk|mo|hant)(?:-|$)/.test(c)) return void 0;
		const base = c.split("-")[0];
		if (base === "es") return c === "es" || c === "es-es" ? "es" : "es_419";
		if (base === "pt") return c === "pt" || c === "pt-br" ? "pt_BR" : "pt_PT";
		if (base === "zh") return "zh_CN";
		return [
			"de",
			"en",
			"fr",
			"it",
			"ja",
			"pl",
			"ru"
		].find((l) => l === base);
	}

	var LIBELLES = [
		["Chaînes suivies", "fr"],
		["Followed Channels", "en"],
		["Kanäle, denen du folgst", "de"],
		["Canales que sigues", "es"],
		["Canais seguidos", "pt_BR"],
		["Canais que segues", "pt_PT"]
	];
	function lire$7() {
		const page = globalThis.document;
		const declaree = langueDe(page?.documentElement.lang);
		const vue = page && LIBELLES.find(([t]) => page.querySelector(`[aria-label="${t}"]`))?.[1];
		if (vue === "es" && declaree?.startsWith("es")) return declaree;
		return vue ?? declaree ?? "en";
	}
	var depart = lire$7();
	var courante =   state(proxy(depart));
	var langue = () => get(courante);

	var etiquette = (l = get(courante)) => l.replace("_", "-");

	var uiLang = depart === "fr" ? "fr" : "en";

	function actualiser() {
		const l = lire$7();
		if (l === get(courante)) return false;
		set(courante, l, true);
		uiLang = l === "fr" ? "fr" : "en";
		return true;
	}
	var garde$1 = (faire) => {
		const faits =   new Map();
		return (l) => {
			if (!faits.has(l)) faits.set(l, faire(l));
			return faits.get(l);
		};
	};
	var nombresDe = garde$1((l) => new Intl.NumberFormat(etiquette(l)));
	var reglesDe = garde$1((l) => new Intl.PluralRules(etiquette(l)));
	var nomsDe = garde$1((l) => new Intl.DisplayNames([etiquette(l)], { type: "language" }));

	function fill(modele, valeurs, l = get(courante)) {
		return modele.replace(/\{(\w+)((?:\|[^|}]*)*)\}/g, (tout, nom, formes) => {
			const v = valeurs[nom];
			if (v === void 0) return tout;
			if (!formes) return typeof v === "number" ? nombresDe(l).format(v) : v;
			const f = formes.slice(1).split("|");
			const r = reglesDe(l).select(Number(v));
			return r === "one" ? f[0] : f.length > 2 && r === "few" ? f[1] : f.at(-1);
		});
	}
	var t = (cle, valeurs = {}, l = get(courante)) => fill(TABLES[l][cle], valeurs, l);

	var ownLanguage = () => get(courante).split("_")[0];

	var captionLanguage = () => toYoutubeLanguage(etiquette()) ?? "en";
	function languageName(code) {
		try {
			return nomsDe(get(courante)).of(code) ?? code;
		} catch {
			return code;
		}
	}

	init_operations();

	if (typeof window !== "undefined") ((globalThis.__svelte ??= {}).v ??=   new Set()).add("5");

	var el = (tag, classe, ...enfants) => {
		const e = document.createElement(tag);
		e.className = classe;
		e.append(...enfants);
		return e;
	};

	function tenirTitre(voulu) {
		const poser = () => {
			if (document.title !== voulu) document.title = voulu;
		};
		poser();
		const o = new MutationObserver(poser);
		o.observe(document.head, {
			childList: true,
			subtree: true,
			characterData: true
		});
		return () => o.disconnect();
	}

	var DAY = 864e5;
	var UNITS = [
		[/^second/, DAY / 86400],
		[/^minute/, DAY / 1440],
		[/^(heure|hour)/, DAY / 24],
		[/^(jour|day)/, DAY],
		[/^(semaine|week)/, 7 * DAY],
		[/^(mois|month)/, 30.44 * DAY],
		[/^(an|year)/, 365.25 * DAY]
	];

	function parseAge(text) {
		const m = text.match(/(\d+)\s+(second|minute|heure|hour|jour|day|semaine|week|mois|month|années?|ans?|year)/i);
		if (!m) return void 0;
		const unit = UNITS.find(([pattern]) => pattern.test(m[2].toLowerCase()))[1];
		const n = Number(m[1]);
		return {
			from: n * unit,
			to: (n + 1) * unit
		};
	}

	function estimateDates(videos, ordered, now = Date.now()) {
		const out = [];
		for (let i = 0; i < videos.length;) {
			let j = i + 1;
			while (ordered && j < videos.length && videos[j].age === videos[i].age) j++;
			const age = videos[i].age ? parseAge(videos[i].age) : void 0;
			for (let k = i; k < j; k++) {
				const { age: _, ...meta } = videos[k];
				if (age) {
					const share = (k - i + .5) / (j - i);
					meta.publishedAt = Math.round(now - age.from - share * (age.to - age.from));
				}
				out.push(meta);
			}
			i = j;
		}
		return out;
	}

	var YoutubeError = class extends Error {
		kind;
		constructor(kind, message) {
			super(message);
			this.kind = kind;
			this.name = "YoutubeError";
		}
	};
	var kindOf = (e) => e instanceof YoutubeError ? e.kind : "offline";

	var instanceOfAny = (object, constructors) => constructors.some((c) => object instanceof c);
	var idbProxyableTypes;
	var cursorAdvanceMethods;
	function getIdbProxyableTypes() {
		return idbProxyableTypes || (idbProxyableTypes = [
			IDBIndex,
			IDBObjectStore,
			IDBCursor,
			IDBDatabase,
			IDBTransaction
		]);
	}
	function getCursorAdvanceMethods() {
		return cursorAdvanceMethods || (cursorAdvanceMethods = [
			"advance",
			"continue",
			"continuePrimaryKey"
		].map((method) => IDBCursor.prototype[method]));
	}
	var transactionDoneMap =   new WeakMap();
	var transformCache =   new WeakMap();
	var reverseTransformCache =   new WeakMap();
	function promisifyRequest(request) {
		const promise = new Promise((resolve, reject) => {
			const unlisten = () => {
				request.removeEventListener("success", success);
				request.removeEventListener("error", error);
			};
			const success = () => {
				resolve(wrap(request.result));
				unlisten();
			};
			const error = () => {
				reject(request.error);
				unlisten();
			};
			request.addEventListener("success", success);
			request.addEventListener("error", error);
		});
		reverseTransformCache.set(promise, request);
		return promise;
	}
	function cacheDonePromiseForTransaction(tx) {
		if (transactionDoneMap.has(tx)) return;
		const done = new Promise((resolve, reject) => {
			const unlisten = () => {
				tx.removeEventListener("complete", complete);
				tx.removeEventListener("error", error);
				tx.removeEventListener("abort", error);
			};
			const complete = () => {
				resolve();
				unlisten();
			};
			const error = () => {
				reject(tx.error || new DOMException("AbortError", "AbortError"));
				unlisten();
			};
			tx.addEventListener("complete", complete);
			tx.addEventListener("error", error);
			tx.addEventListener("abort", error);
		});
		transactionDoneMap.set(tx, done);
	}
	var idbProxyTraps = {
		get(target, prop, receiver) {
			if (target instanceof IDBTransaction) {
				if (prop === "done") return transactionDoneMap.get(target);
				if (prop === "store") return receiver.objectStoreNames[1] ? void 0 : receiver.objectStore(receiver.objectStoreNames[0]);
			}
			return wrap(target[prop]);
		},
		set(target, prop, value) {
			target[prop] = value;
			return true;
		},
		has(target, prop) {
			if (target instanceof IDBTransaction && (prop === "done" || prop === "store")) return true;
			return prop in target;
		}
	};
	function replaceTraps(callback) {
		idbProxyTraps = callback(idbProxyTraps);
	}
	function wrapFunction(func) {
		if (getCursorAdvanceMethods().includes(func)) return function(...args) {
			func.apply(unwrap(this), args);
			return wrap(this.request);
		};
		return function(...args) {
			return wrap(func.apply(unwrap(this), args));
		};
	}
	function transformCachableValue(value) {
		if (typeof value === "function") return wrapFunction(value);
		if (value instanceof IDBTransaction) cacheDonePromiseForTransaction(value);
		if (instanceOfAny(value, getIdbProxyableTypes())) return new Proxy(value, idbProxyTraps);
		return value;
	}
	function wrap(value) {
		if (value instanceof IDBRequest) return promisifyRequest(value);
		if (transformCache.has(value)) return transformCache.get(value);
		const newValue = transformCachableValue(value);
		if (!Object.is(newValue, value)) {
			transformCache.set(value, newValue);
			reverseTransformCache.set(newValue, value);
		}
		return newValue;
	}
	var unwrap = (value) => reverseTransformCache.get(value);

	function openDB(name, version, { blocked, upgrade, blocking, terminated } = {}) {
		const request = indexedDB.open(name, version);
		const openPromise = wrap(request);
		if (upgrade) request.addEventListener("upgradeneeded", (event) => {
			upgrade(wrap(request.result), event.oldVersion, event.newVersion, wrap(request.transaction), event);
		});
		if (blocked) request.addEventListener("blocked", (event) => blocked(event.oldVersion, event.newVersion, event));
		openPromise.then((db) => {
			if (terminated) db.addEventListener("close", () => terminated());
			if (blocking) db.addEventListener("versionchange", (event) => blocking(event.oldVersion, event.newVersion, event));
		}).catch(() => {});
		return openPromise;
	}
	var readMethods = [
		"get",
		"getKey",
		"getAll",
		"getAllKeys",
		"count"
	];
	var writeMethods = [
		"put",
		"add",
		"delete",
		"clear"
	];
	var cachedMethods = {};
	function getMethod(target, prop) {
		if (!(target instanceof IDBDatabase && !(prop in target) && typeof prop === "string")) return;
		if (cachedMethods[prop]) return cachedMethods[prop];
		const targetFuncName = prop.replace(/FromIndex$/, "");
		const useIndex = prop !== targetFuncName;
		const isWrite = writeMethods.includes(targetFuncName);
		if (!(targetFuncName in (useIndex ? IDBIndex : IDBObjectStore).prototype) || !(isWrite || readMethods.includes(targetFuncName))) return;
		const method = async function(storeName, ...args) {
			const tx = this.transaction(storeName, isWrite ? "readwrite" : "readonly");
			let target = tx.store;
			if (useIndex) target = target.index(args.shift());
			return (await Promise.all([target[targetFuncName](...args), isWrite && tx.done]))[0];
		};
		return cachedMethods[prop] = method;
	}
	replaceTraps((oldTraps) => ({
		...oldTraps,
		get: (target, prop, receiver) => getMethod(target, prop) || oldTraps.get(target, prop, receiver),
		has: (target, prop) => !!getMethod(target, prop) || oldTraps.has(target, prop)
	}));
	var advanceMethodProps = [
		"advance",
		"continue",
		"continuePrimaryKey"
	];
	var methodMap = {};
	var advanceResults =   new WeakMap();
	var ittrProxiedCursorToOriginalProxy =   new WeakMap();
	var cursorIteratorTraps = { get(target, prop) {
		if (!advanceMethodProps.includes(prop)) return target[prop];
		let cachedFunc = methodMap[prop];
		if (!cachedFunc) cachedFunc = methodMap[prop] = function(...args) {
			advanceResults.set(this, ittrProxiedCursorToOriginalProxy.get(this)[prop](...args));
		};
		return cachedFunc;
	} };
	async function* iterate(...args) {
		let cursor = this;
		if (!(cursor instanceof IDBCursor)) cursor = await cursor.openCursor(...args);
		if (!cursor) return;
		cursor = cursor;
		const proxiedCursor = new Proxy(cursor, cursorIteratorTraps);
		ittrProxiedCursorToOriginalProxy.set(proxiedCursor, cursor);
		reverseTransformCache.set(proxiedCursor, unwrap(cursor));
		while (cursor) {
			yield proxiedCursor;
			cursor = await (advanceResults.get(proxiedCursor) || cursor.continue());
			advanceResults.delete(proxiedCursor);
		}
	}
	function isIteratorProp(target, prop) {
		return prop === Symbol.asyncIterator && instanceOfAny(target, [
			IDBIndex,
			IDBObjectStore,
			IDBCursor
		]) || prop === "iterate" && instanceOfAny(target, [IDBIndex, IDBObjectStore]);
	}
	replaceTraps((oldTraps) => ({
		...oldTraps,
		get(target, prop, receiver) {
			if (isIteratorProp(target, prop)) return iterate;
			return oldTraps.get(target, prop, receiver);
		},
		has(target, prop) {
			return isIteratorProp(target, prop) || oldTraps.has(target, prop);
		}
	}));

	var VIE$1 = 2592e6;
	var ouverture;
	var base = () => ouverture ??= openDB("tse-archives", 1, {
		upgrade(d) {
			d.createObjectStore("reponses", { keyPath: "cle" }).createIndex("le", "le");
		},
		terminated() {
			ouverture = void 0;
		}
	});

	var existe = async (nom) => {
		try {
			return (await indexedDB.databases()).some((d) => d.name === nom);
		} catch {
			return true;
		}
	};
	var vive =   new Map();

	var oublis = 0, efface = Promise.resolve();

	async function relire(cle, partout = false) {
		const m = vive.get(cle), avant = oublis;
		if (m && !partout) return m;
		try {
			await efface;
			const g = await (await base()).get("reponses", cle);
			if (avant !== oublis) return await relire(cle, partout);
			if (!g || Date.now() - g.le > VIE$1 || m && m.le >= g.le) return m;
			vive.set(cle, g);
			return g;
		} catch {
			return m;
		}
	}
	async function garder(cle, v) {
		const g = {
			cle,
			le: Date.now(),
			v
		};
		vive.set(cle, g);
		try {
			await (await base()).put("reponses", g);
		} catch {}
	}

	async function oublier(cle) {
		oublis++;
		if (cle) vive.delete(cle);
		else vive.clear();
		const ici = (async () => {
			if (!await existe("tse-archives")) return;
			try {
				const b = await base();
				await (cle ? b.delete("reponses", cle) : b.clear("reponses"));
			} catch {}
		})();
		efface = Promise.all([efface, ici]);
		await ici;
	}
	var combien$1 = async () => {
		try {
			return !await existe("tse-archives") ? 0 : await (await base()).count("reponses");
		} catch {
			return 0;
		}
	};

	async function menage() {
		try {
			if (!await existe("tse-archives")) return;
			const tx = (await base()).transaction("reponses", "readwrite");
			let c = await tx.store.index("le").openCursor(IDBKeyRange.upperBound(Date.now() - VIE$1));
			while (c) {
				await c.delete();
				c = await c.continue();
			}
			await tx.done;
		} catch {}
	}
	var enCours$1 =   new Map();

	async function lireAvec(cle, duree, demander, surAncienne) {
		let g = await relire(cle);
		if (duree === -1) {
			if (g) return g.v;
			throw new Error("Rien de gardé");
		}
		if (g && Date.now() - g.le < duree) return g.v;
		if (g) g = await relire(cle, true);
		if (g && Date.now() - g.le < duree) return g.v;
		let p = enCours$1.get(cle);
		if (!p) {
			p = demander().then(async (v) => (await garder(cle, v), v)).finally(() => enCours$1.delete(cle));
			enCours$1.set(cle, p);
		}
		try {
			return await p;
		} catch (e) {
			if (!g) throw e;
			surAncienne?.(g.le);
			return g.v;
		}
	}

	var YOUTUBE = "https://www.youtube.com";

	var CLE$10 = "tse:archives:journal";
	var REPOS$2 = "tse:archives:repos";
	var lire$6 = (cle) => {
		try {
			return localStorage.getItem(cle);
		} catch {
			return null;
		}
	};
	var ecrire$2 = (cle, v) => {
		try {
			localStorage.setItem(cle, v);
		} catch {}
	};
	var aujourdhui$1 = () => {
		const d =   new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	};
	var lireJournal = () => {
		try {
			return JSON.parse(lire$6(CLE$10) ?? "{}") ?? {};
		} catch {
			return {};
		}
	};
	var enAttente = {
		ok: 0,
		echec: 0,
		refus: 0
	};
	var minuteur = 0;
	var verser = () => {
		minuteur = 0;
		const j = lireJournal();
		const jour = aujourdhui$1();
		const a = j[jour] ?? {
			ok: 0,
			echec: 0,
			refus: 0
		};
		j[jour] = {
			ok: a.ok + enAttente.ok,
			echec: a.echec + enAttente.echec,
			refus: a.refus + enAttente.refus
		};
		enAttente = {
			ok: 0,
			echec: 0,
			refus: 0
		};
		ecrire$2(CLE$10, JSON.stringify(Object.fromEntries(Object.entries(j).sort().slice(-14))));
	};
	var oublierJournal = () => {
		enAttente = {
			ok: 0,
			echec: 0,
			refus: 0
		};
		try {
			localStorage.removeItem(CLE$10);
		} catch {}
	};
	var noterDemande = (quoi) => {
		enAttente[quoi]++;
		minuteur ||= window.setTimeout(verser, 1e3);
	};

	var PAUSE = 6e5;
	var reposer = () => ecrire$2(REPOS$2, String(Date.now() + PAUSE));
	var reposJusqua = () => Number(lire$6(REPOS$2)) || 0;

	var muet = () => new YoutubeError("offline", "YouTube ne répond pas");

	var Pont = class {
		cadre;
		surNouvelle;
		surPret;
		patient;
		port;
		suivant = 1;
		attentes =   new Map();
		reveils = [];
		controles = 0;
		enControle = false;

		perdu = false;

		vu = 0;
		fin = new AbortController();
		constructor(cadre, surNouvelle = () => {}, surPret = () => {},

		patient = false) {
			this.cadre = cadre;
			this.surNouvelle = surNouvelle;
			this.surPret = surPret;
			this.patient = patient;
			window.addEventListener("message", (e) => {
				if (e.source !== cadre.contentWindow || e.origin !== "https://www.youtube.com" || e.data?.tse !== "archives-cadre") return;
				if (e.data.muette) this.controler();
				else this.brancher();
			}, { signal: this.fin.signal });
			cadre.addEventListener("load", () => {
				if (!this.port) cadre.contentWindow?.postMessage({ tse: "archives-la" }, YOUTUBE);
			}, { signal: this.fin.signal });
		}
		get pret() {
			return !!this.port;
		}

		controler() {
			if (!this.patient) return this.surNouvelle({ event: "refus" });
			if (this.enControle) return;
			this.enControle = true;
			noterDemande("refus");
			if (++this.controles < 3) {
				setTimeout(() => {
					this.enControle = false;
					if (!this.fin.signal.aborted) this.cadre.src = `${YOUTUBE}/embed/`;
				}, 2e3 * this.controles);
				return;
			}
			this.perdu = true;
			reposer();
			for (const r of this.reveils.splice(0)) r.ko(enRepos());
		}
		brancher() {
			this.perdre();
			const { port1, port2 } = new MessageChannel();
			port1.onmessage = ({ data }) => {
				this.vu = Date.now();
				if ("event" in data) return this.surNouvelle(data);
				const a = this.attentes.get(data.id);
				this.attentes.delete(data.id);
				if (!a) return;
				if ("error" in data) a.ko(new YoutubeError(data.kind, data.error));
				else a.ok(data.result);
			};
			this.cadre.contentWindow.postMessage({ tse: "archives-port" }, YOUTUBE, [port2]);
			this.port = port1;
			for (const r of this.reveils.splice(0)) r.ok();
			this.surPret();
		}

		perdre() {
			this.port?.close();
			this.port = void 0;
			const perdu = new YoutubeError("offline", "Le cadre YouTube a été rechargé");
			for (const a of [...this.attentes.values()]) a.ko(perdu);
			this.attentes.clear();
		}
		attendre(signal) {
			if (this.port) return Promise.resolve();
			return new Promise((ok, ko) => {
				const minuteur = setTimeout(() => {
					this.perdu = true;
					ko(muet());
				}, 2e4);
				this.reveils.push({
					ok: () => (clearTimeout(minuteur), ok()),
					ko: (e) => (clearTimeout(minuteur), ko(e))
				});
				signal?.addEventListener("abort", () => (clearTimeout(minuteur), ko(signal.reason)), { once: true });
			});
		}
		async demander(method, params, signal) {
			signal?.throwIfAborted();
			await this.attendre(signal);
			return new Promise((resolve, reject) => {
				const id = this.suivant++, debut = Date.now();
				const minuteur = setTimeout(() => {
					this.perdu ||= this.vu < debut;
					annuler(muet());
				}, 3e4);
				const annuler = (raison) => {
					this.attentes.delete(id);
					this.port?.postMessage({
						id,
						cancel: true
					});
					finir();
					reject(raison);
				};
				const surArret = () => annuler(signal.reason);
				const finir = () => {
					clearTimeout(minuteur);
					signal?.removeEventListener("abort", surArret);
				};
				signal?.addEventListener("abort", surArret, { once: true });
				this.attentes.set(id, {
					ok: (v) => (finir(), resolve(v)),
					ko: (e) => (finir(), reject(e))
				});
				this.port.postMessage({
					id,
					method,
					params
				});
			});
		}
		fermer() {
			this.fin.abort();
			this.perdre();
			for (const r of this.reveils.splice(0)) r.ko(muet());
		}
	};
	var cache;
	var lecteurCache = () => {
		if (cache?.cadre.isConnected && !cache.perdu) return cache;
		fermerLecteurCache();
		const cadre = document.createElement("iframe");
		cadre.id = "tse-archives-lecteur";
		cadre.tabIndex = -1;
		cadre.setAttribute("aria-hidden", "true");
		cadre.title = "";
		cadre.referrerPolicy = "strict-origin-when-cross-origin";
		cadre.setAttribute("sandbox", "allow-same-origin");
		cadre.setAttribute("credentialless", "");
		cadre.src = `${YOUTUBE}/embed/`;
		cache = new Pont(cadre, void 0, void 0, true);
		(document.body ?? document.documentElement).append(cadre);
		return cache;
	};
	var fermerLecteurCache = () => {
		cache?.cadre.remove();
		cache?.fermer();
		cache = void 0;
	};

	var PLACES$1 = 10, PRUDENCE = 2, CONFIANCE = 20;
	var places = PLACES$1, bonnes = 0;
	var occupees = 0;

	var MONTRE =   new Set([
		"flux",
		"liste",
		"list",
		"playlists"
	]);
	var file$1 = [], presse = [];
	var servir = () => {
		for (let f; occupees < places && (f = presse.shift() ?? file$1.shift()); f()) occupees++;
	};
	var prendre = (method) => new Promise((r) => {
		(MONTRE.has(method) ? presse : file$1).push(r);
		servir();
	});
	var rendre = () => {
		occupees--;
		servir();
	};

	var mesurer = (oui) => {
		if (!oui) {
			places = PRUDENCE;
			bonnes = 0;
		} else if (places < PLACES$1 && ++bonnes >= CONFIANCE) {
			places++;
			bonnes = 0;
		}
	};

	async function calme() {
		do
			await new Promise((r) => setTimeout(r, 250));
		while (document.hidden || file$1.length || presse.length || occupees > 1);
	}

	var SIESTE = 12e4;
	var enVol = 0;
	var sieste;

	var refus$1 = 0, refuseLe = -1e400;

	var sansRecherche = 0;
	var enRepos = (method) => Math.max(reposJusqua(), method === "cherche" ? sansRecherche : 0) > Date.now() ? new YoutubeError("blocked", "YouTube demande de ralentir") : void 0;

	async function youtube(method, params, signal) {
		const sousTitres = method === "transcript";
		const repos = !sousTitres && enRepos(method);
		if (repos) throw repos;
		if (!sousTitres) await prendre(method);
		enVol++;
		clearTimeout(sieste);
		try {
			signal?.throwIfAborted();
			for (let essai = 0;; essai++) {
				const encore = !sousTitres && enRepos(method);
				if (encore) throw encore;
				const partie = performance.now();
				try {
					const r = await lecteurCache().demander(method, params, signal);
					noterDemande("ok");
					refus$1 = 0;
					if (!sousTitres) mesurer(true);
					return r;
				} catch (e) {
					if (signal?.aborted) throw e;
					const genre = e instanceof YoutubeError ? e.kind : "offline";
					const tue = genre === "blocked" ? enRepos(method) : void 0;
					if (tue) throw tue;
					noterDemande(genre === "blocked" ? "refus" : "echec");
					if (genre === "blocked" && method === "cherche") sansRecherche = Date.now() + PAUSE;
					else if (genre === "blocked" && !sousTitres) {
						mesurer(false);
						if (partie > refuseLe) {
							refuseLe = performance.now();
							refus$1++;
						}
						if (refus$1 >= 3) {
							refus$1 = 0;
							reposer();
						}
					}
					if (sousTitres || essai >= (genre === "retry" ? 2 : genre === "offline" ? 1 : 0)) throw e;
					await new Promise((r) => setTimeout(r, 400 * 2 ** essai));
				}
			}
		} finally {
			if (!--enVol) sieste = setTimeout(fermerLecteurCache, SIESTE);
			if (!sousTitres) rendre();
		}
	}

	var MARKS = /[\u0300-\u036f]/g;
	var strip = (s) => s.normalize("NFD").replace(MARKS, "").normalize("NFC").toLowerCase();
	function normalize(text) {
		const typographic = text.replace(/[’‘ʼ]/g, "'");
		const whole = strip(typographic);
		if (whole.length === typographic.length) return whole;
		let out = "";
		for (let i = 0; i < typographic.length; i++) {
			const c = typographic[i];
			const flat = strip(c);
			out += flat.length === 1 ? flat : flat.length === 0 ? "\u0001" : c;
		}
		return out;
	}
	var WORD = /[\p{L}\p{N}]+/gu;

	var UNSPACED = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]/u;
	var isUnspaced = (word) => UNSPACED.test(word);
	var words = (normalized) => normalized.match(WORD) ?? [];

	function inflections(word) {
		const out =   new Set([word]);
		if (word.length < 3 || /\d/.test(word)) return [...out];
		if (/[^s]s$/.test(word) && word.length > 3) out.add(word.slice(0, -1));
		if (/(s|x|z|ch|sh)es$/.test(word)) out.add(word.slice(0, -2));
		if (/(eau|eu|ou)x$/.test(word)) out.add(word.slice(0, -1));
		if (/[^e]aux$/.test(word)) {
			out.add(`${word.slice(0, -3)}al`);
			out.add(`${word.slice(0, -3)}ail`);
		}
		if (/ies$/.test(word) && word.length > 4) out.add(`${word.slice(0, -3)}y`);
		if (!/[sxz]$/.test(word)) out.add(`${word}s`);
		if (/(s|x|z|ch|sh)$/.test(word)) out.add(`${word}es`);
		if (/(eau|eu|ou)$/.test(word)) out.add(`${word}x`);
		if (/(al|ail)$/.test(word)) out.add(word.replace(/a(l|il)$/, "aux"));
		if (/[^aeiou]y$/.test(word)) out.add(`${word.slice(0, -1)}ies`);
		return [...out];
	}

	var MIN$2 = 6e4, H$3 = 36e5, J = 864e5;
	var faits =   new Map();
	var relatif = (l, o = {}) => {
		const cle = `${l} ${o.style} ${o.numeric}`;
		if (!faits.has(cle)) faits.set(cle, new Intl.RelativeTimeFormat(etiquette(l), o));
		return faits.get(cle);
	};
	var decouper = (age) => {
		if (age < H$3) return [Math.max(1, Math.floor(age / MIN$2)), "minute"];
		if (age < J) return [Math.floor(age / H$3), "hour"];
		if (age < 30 * J) return [Math.floor(age / J), "day"];
		if (age < 365 * J) return [Math.floor(age / (30.44 * J)), "month"];
		return [Math.floor(age / (365.25 * J)) || 1, "year"];
	};

	var ilYA = (le, l = langue()) => {
		const [n, u] = decouper(Math.max(0, Date.now() - le));
		return relatif(l).format(-n, u);
	};

	var UNITES$1 = [
		[/^sec/, "second"],
		[/^min/, "minute"],
		[/^h/, "hour"],
		[/^(jour|day)/, "day"],
		[/^(sem|week)/, "week"],
		[/^mo/, "month"],
		[/^(an|year)/, "year"]
	];
	var ageDit = (texte, l = langue()) => {
		const m = texte.toLowerCase().match(/(\d+)\s+(sec|min|heure|hour|jour|day|sem|week|mois|month|an|year)/);
		const u = m && UNITES$1.find(([r]) => r.test(m[2]));
		return u ? relatif(l).format(-Number(m[1]), u[1]) : texte;
	};

	var ilYACourt = (le, l = langue()) => {
		const [n, u] = decouper(Math.max(0, Date.now() - le));
		return relatif(l, { style: "short" }).format(-n, u).replace(".", "");
	};

	var ilYAAns = (n, l = langue()) => {
		const d = relatif(l).format(-n, "year");
		return d.charAt(0).toLocaleUpperCase(etiquette(l)) + d.slice(1);
	};

	var jourDit = (le, l = langue()) => new Intl.DateTimeFormat(etiquette(l), {
		day: "numeric",
		month: "long"
	}).format(le).replace(l === "fr" ? /^1 / : /^$/, "1er ");
	var dateDite = (le, l = langue()) => new Intl.DateTimeFormat(etiquette(l), {
		day: "numeric",
		month: "short",
		year: "numeric"
	}).format(le);

	var enumerer = (noms, l = langue()) => new Intl.ListFormat(etiquette(l)).format(noms);
	var debutDuJour = (t = Date.now()) => {
		const d = new Date(t);
		d.setHours(0, 0, 0, 0);
		return d.getTime();
	};
	var MOIS_FR = [
		"janv",
		"févr",
		"mars",
		"avr",
		"mai",
		"juin",
		"juil",
		"août",
		"sept",
		"oct",
		"nov",
		"déc"
	];
	var MOIS_EN = [
		"jan",
		"feb",
		"mar",
		"apr",
		"may",
		"jun",
		"jul",
		"aug",
		"sep",
		"oct",
		"nov",
		"dec"
	];

	function jourDe(maj, maintenant = Date.now()) {
		if (!maj) return void 0;
		const t = maj.toLowerCase();
		const aujourdhui = debutDuJour(maintenant);
		if (/aujourd|today/.test(t)) return aujourdhui;
		if (/\bhier\b|yesterday/.test(t)) return debutDuJour(aujourdhui - J / 2);
		const il = t.match(/(\d+)\s*(jour|day)/);
		if (il) return debutDuJour(aujourdhui - Number(il[1]) * J + J / 2);
		const fr = t.match(/(\d{1,2})(?:er)?\s+([a-zéû]+)\.?\s+(\d{4})/);
		const en = t.match(/([a-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(\d{4})/);
		const mois = fr ? MOIS_FR.findIndex((m) => fr[2].startsWith(m)) : en ? MOIS_EN.indexOf(en[1]) : -1;
		if (mois < 0) return void 0;
		return new Date(Number((fr ?? en)[3]), mois, Number(fr ? fr[1] : en[2])).getTime();
	}

	var parJour = (jour, l = langue()) => {
		const n = Math.round((debutDuJour() - jour) / J);
		if (n < 30) return relatif(l, { numeric: "auto" }).format(-Math.max(0, n), "day");
		const [k, u] = decouper(Date.now() - jour);
		return relatif(l).format(-k, u);
	};
	var abrege = (n) => new Intl.NumberFormat(etiquette(), {
		notation: "compact",
		maximumFractionDigits: 1
	}).format(n);
	var compare = (a, b) => a.localeCompare(b, etiquette());

	var combien = (p, l = langue()) => p.nombre === void 0 && (p.suite || p.encore) ? t("plusDeVideos", { n: p.videos.length }, l) : t("nVideos", { n: p.nombre ?? p.videos.length }, l);

	var avancee = (p, vues) => vues && !p.suite && !p.encore ? t("videosVues", {
		fait: vues,
		n: p.videos.length
	}) : "";

	var nomListe = (p) => p.id.startsWith("UULV") ? t("directs") : p.id.startsWith("UU") ? t("toutesVideos") : p.titre;

	var tempsDit = (secondes, l = langue()) => {
		const dire = (n, unit) => new Intl.NumberFormat(etiquette(l), {
			style: "unit",
			unit,
			unitDisplay: "short"
		}).format(n);
		const s = Math.round(secondes), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = h ? 0 : s % 60;
		return [
			h && dire(h, "hour"),
			m && dire(m, "minute"),
			(r || !(h || m)) && dire(r, "second")
		].filter(Boolean).join(" ");
	};

	var horloge = (s) => {
		const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), r = Math.floor(s % 60);
		return h ? `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}` : `${m}:${String(r).padStart(2, "0")}`;
	};

	var CLIENT = "kimne78kx3ncx6brgo4mv6wki5h1ko";
	var RE_LOGIN = /^[a-z0-9_]{1,25}$/;

	var RE_VOD = /\bvods?\b|replay|redif|archiv|vod$|vods$|full ?stream|streams? complet|live channel|past broadcast|архивы? стрим|запис[ьи] стрим/i;

	var AILLEURS = new RegExp([
		"(?:vods?|replays?|redif\\p{L}*)(?:\\s+(?:sont|est|dispo\\p{L}*|compl[eè]te?s?|enti[eè]re?s?|aussi|uniquement|toujours|are|is|available|full|only|also))*\\s+(?:sur|on|at)\\s+(?:ma |mon |my |notre |the |la )?(?:cha[iî]ne |channel |page )?twitch",
		"(?:vods?|replays?|redif\\p{L}*)[^.!?]{0,40}\\s(?:sont|dispo\\p{L}*|are|available)(?:\\s+\\p{L}+){0,2}\\s+(?:sur|on|at)\\s+(?:ma |mon |my |notre |the |la )?(?:cha[iî]ne |channel |page )?twitch",
		"(?:vods?|replays?|redif\\p{L}*)[^.!?]{0,30}(?<!\\p{L})(?:liens?|links?)(?!\\p{L})",
		"(?:sont|dispo\\p{L}*|retrouve\\p{L}*|available|are|find)(?!\\p{L})[^.!?]{0,40}\\s(?:sur|on)\\s+(?:ma|mon|my|la|the|notre)\\s+(?:cha[iî]ne|channel)\\s+(?:secondaire|vods?|replays?|redif\\p{L}*)"
	].join("|"), "iu");
	var SANS = /(?<!\p{L})(?:pas|plus|aucune?|sans|no|not|without)\s+(?:de |d[’']|any )?(?:vods?|replays?|redif)/iu;

	var ditVod = (description) => description.split(/\n+/).map((l) => l.replace(/\binstant replays?\b|\breplay(?: value|ab)\w*/gi, "")).some((l) => RE_VOD.test(l) && !AILLEURS.test(l) && !SANS.test(l) && (!/archiv/i.test(l) || RE_VOD.test(l.replace(/archiv/gi, "")) || /stream|lives?\b|twitch|directs?\b/i.test(l)) && !/https?:\/\/|www\.|youtube\.com|(?:^|\s)@[\w.-]{3,}/i.test(l) && !/(?:premi[èe]re?|1[èe]?re|first)\s+(?:vods?|replays?|rediff)/i.test(l) && !/(?:autre|seconde?|deuxi[èe]me|secondaire|2[èe]?(?:me)?|second|other|2nd)\s+(?:cha[iî]ne|channel)|(?:cha[iî]ne|channel)\s+(?:secondaire|vods?|replays?|rediff\p{L}*)\s*:/iu.test(l));

	var RE_FAN = new RegExp([
		"un-?official",
		"(?:non|not|pas|isn[’']t)[- ](?:an |the |une? |la |his |her )?(?:cha[iî]ne |channel )?offi[cz]i",
		"no (?:es )?(?:un |el |la )?(?:canal |cuenta )?oficial",
		"n[ãa]o (?:[ée] )?(?:o |um )?(?:canal )?oficial",
		"non (?:[èe] )?(?:il |un )?(?:canale )?ufficiale",
		"(?:inoffiziell|(?:nicht|kein) (?:der )?offiziell)",
		"неофициальн",
		"не является официальн",
		"not (?:affiliated|associated)",
		"fan[- ]?(?:made|run|channel|page|account|archive)",
		"(?:g[ée]r[ée]e?|tenue?|cr[ée][ée]e?|faite?|run|made|managed|maintained|created|hosted)\\s+(?:par|by)\\s+(?:une? |des |la |les |an? |the |some )?(?:fans?|viewers?|abonn[ée]e?s?|spectat\\p{L}+|communaut[ée]|community)(?!\\p{L})",
		"(?:cha[iî]ne|compte|page|canal) (?:de )?fans?(?!\\p{L})"
	].join("|"), "iu");
	var nonOfficielle = (texte) => RE_FAN.test(texte);
	var RE_LISTE_VOD = /(?<!\p{L})vods?(?!\p{L})|redif|replay|full ?streams?|(?:streams?|lives?|directs?) (?:complets?|entiers?)|past broadcast|archives?\P{L}.*(?:twitch|stream|live)|(?:twitch|streams?|lives?)\P{L}.*archives?/iu;

	var listeVod = (titre) => RE_LISTE_VOD.test(titre) && !/\breviews?\b/i.test(titre);
	var REQUETE = "query TseArchives($l:[String!]){users(logins:$l){login displayName profileImageURL(width:150) description followers{totalCount} roles{isPartner} channel{socialMedias{name title url}} panels{... on DefaultPanel{title linkURL description}}}}";

	var decoder = (t) => {
		try {
			return decodeURIComponent(t);
		} catch {
			return t;
		}
	};
	var RE_YT = /https?:\/\/(?:www\.|m\.|music\.)?(?:youtube\.com|youtu\.be)\/[^\s"'<>)\]]+/gi;
	var lireBrut = (u) => {
		const liens =   new Map();
		const poser = (url, titre) => {
			const propre = url.replace(/[.,;:!?]+$/, "");
			const cle = propre.toLowerCase().replace(/\/+$/, "");
			const vod = RE_VOD.test(titre) || RE_VOD.test(decoder(propre));
			const deja = liens.get(cle);
			if (deja) deja.vod ||= vod;
			else liens.set(cle, {
				url: propre,
				titre,
				vod
			});
		};
		for (const s of u.channel?.socialMedias ?? []) for (const [m] of (s?.url ?? "").matchAll(RE_YT)) poser(m, s.title ?? "");
		for (const p of u.panels ?? []) {
			if (!p) continue;
			if (p.linkURL) for (const [m] of p.linkURL.matchAll(RE_YT)) poser(m, p.title ?? "");
			for (const [m] of (p.description ?? "").matchAll(RE_YT)) poser(m, p.title ?? "");
		}
		for (const [m] of (u.description ?? "").matchAll(RE_YT)) poser(m, "");
		return {
			login: u.login,
			nom: u.displayName || u.login,
			avatar: /^https:\/\/static-cdn\.jtvnw\.net\//.test(u.profileImageURL ?? "") ? u.profileImageURL : "",
			followers: u.followers?.totalCount,
			partenaire: !!u.roles?.isPartner,
			liens: [...liens.values()].slice(0, 12)
		};
	};

	async function gql(demandes) {
		const r = await fetch("https://gql.twitch.tv/gql", {
			method: "POST",
			credentials: "omit",
			headers: {
				"Client-ID": CLIENT,
				"Content-Type": "application/json"
			},
			body: JSON.stringify(demandes)
		});
		if (!r.ok) throw new Error(`Twitch : ${r.status}`);
		const d = await r.json();
		return Array.isArray(d) ? d.map((x) => x?.data ?? void 0) : [];
	}
	var JOUR$8 = 864e5;

	async function demander$1(logins) {
		const r = await fetch("https://gql.twitch.tv/gql", {
			method: "POST",
			credentials: "omit",
			headers: {
				"Client-ID": CLIENT,
				"Content-Type": "application/json"
			},
			body: JSON.stringify({
				query: REQUETE,
				variables: { l: logins }
			})
		});
		if (!r.ok) throw new Error(`Twitch : ${r.status}`);
		const d = await r.json();
		if (!Array.isArray(d?.data?.users)) throw new Error("Twitch : réponse illisible");
		return Object.assign(new Map(d.data.users.flatMap((u) => u?.login ? [[u.login, lireBrut(u)]] : [])), { entiere: !d.errors?.length });
	}

	async function enLive(login) {
		return !!(await (await fetch("https://gql.twitch.tv/gql", {
			method: "POST",
			credentials: "omit",
			headers: {
				"Client-ID": CLIENT,
				"Content-Type": "application/json"
			},
			body: JSON.stringify({
				query: "query TseArchivesLive($l:String!){user(login:$l){stream{id}}}",
				variables: { l: login }
			})
		})).json())?.data?.user?.stream;
	}

	var PAR_LOT = 5, LOTS = 6;

	var FICHE = "twitch2:";

	var enRoute =   new Map();
	var file = [];
	var envois = 0;
	var demanderFiche = (login) => {
		let p = enRoute.get(login);
		if (!p) {
			p = new Promise((rendre) => {
				if (file.push({
					login,
					rendre
				}) === 1) queueMicrotask(envoyer);
			}).finally(() => enRoute.delete(login));
			enRoute.set(login, p);
		}
		return p;
	};
	var envoyer = () => {
		while (envois < LOTS && file.length) {
			envois++;
			parLot(file.splice(0, PAR_LOT)).finally(() => {
				envois--;
				envoyer();
			});
		}
	};
	async function parLot(lot) {
		const logins = lot.map((x) => x.login);
		const lus = await demander$1(logins).catch(() => new Promise((r) => setTimeout(r, 1500)).then(() => demander$1(logins))).catch(() => void 0);
		for (const { login, rendre } of lot) {
			const s = lus?.get(login) ?? (lus?.entiere ? null : void 0);
			if (s !== void 0) garder(FICHE + login, s);
			rendre(s);
		}
	}

	async function fiches(logins, exactes = false) {
		const gardees = await Promise.all([...new Set(logins)].filter((l) => RE_LOGIN.test(l)).map(async (l) => [l, await relire(FICHE + l)]));
		return new Map(gardees.map(([l, g]) => {
			const p = g && Date.now() - g.le < JOUR$8 ? Promise.resolve(g.v) : demanderFiche(l).then((s) => s ?? (s === null ? null : g?.v));
			const f = (g?.v && !exactes ? Promise.resolve(g.v) : p).then((s) => {
				if (s === void 0) throw new Error("Twitch");
				return s ?? void 0;
			});
			f.catch(() => {});
			return [l, f];
		}));
	}

	async function streamers(logins, perdues) {
		const out =   new Map();
		for (const [l, f] of await fiches(logins)) {
			const s = await f.catch(() => void perdues?.add(l));
			if (s) out.set(l, s);
		}
		return out;
	}
	var RELEVE = "tse:roster", BOUTONS = "tse:archives:boutons";
	var lireDates = (brut) => {
		try {
			return JSON.parse(brut ?? "{}") ?? {};
		} catch {
			return {};
		}
	};

	var enBarre =   new Map();
	function noterBarre() {
		if (!document.body || document.body.matches(".tse-global-mode, .tse-global-ready")) return;
		for (const a of document.querySelectorAll("#side-nav a[data-test-selector=\"followed-channel\"]")) {
			const l = a.getAttribute("href")?.match(/^(?:https:\/\/www\.twitch\.tv)?\/([a-z0-9_]{1,25})\/?$/i)?.[1]?.toLowerCase();
			if (l && !enBarre.has(l) && !a.closest("[data-tse-synthetic=\"true\"]")) enBarre.set(l, Date.now());
		}
	}
	var barreVue = () => enBarre.size > 0;
	var gardees;
	function dates() {
		let releve = null, boutons = null;
		try {
			releve = localStorage.getItem(RELEVE);
			boutons = localStorage.getItem(BOUTONS);
		} catch {}
		if (gardees && gardees.releve === releve && gardees.boutons === boutons && gardees.barre === enBarre.size) return gardees.dates;
		const d = {};
		for (const [l, t] of [
			...Object.entries(lireDates(releve)),
			...Object.entries(lireDates(boutons)),
			...enBarre
		]) if (RE_LOGIN.test(l) && Math.abs(Number(t)) > Math.abs(d[l] ?? 0)) d[l] = Number(t);
		gardees = {
			releve,
			boutons,
			barre: enBarre.size,
			dates: d
		};
		return d;
	}
	var suit = (login) => (dates()[login] ?? 0) > 0;

	var suivies = () => Object.entries(dates()).filter(([, t]) => t > 0).sort((a, b) => b[1] - a[1]).map(([l]) => l);

	function noterBouton(login, oui) {
		if (!RE_LOGIN.test(login) || suit(login) === oui) return;
		try {
			const b = lireDates(localStorage.getItem(BOUTONS));
			b[login] = oui ? Date.now() : -Date.now();
			localStorage.setItem(BOUTONS, JSON.stringify(Object.fromEntries(Object.entries(b).sort((x, y) => Math.abs(y[1]) - Math.abs(x[1])).slice(0, 200))));
		} catch {}
	}

	var H$2 = 36e5;
	var JOUR$7 = 24 * H$2;
	var SIX = 6 * H$2;
	var DEMI$1 = 18e5;
	var quandListe = (exacte, tri) => !tri ? void 0 : exacte ? (l) => ilYA(tri, l) : (l) => parJour(tri, l);
	var ranger$1 = ({ quand: _, ...p }) => p;
	var sortir = (p) => ({
		...p,
		quand: quandListe(p.exacte, p.tri)
	});
	var quandVideo = (v, l) => v.le || v.vers ? ilYA(v.le ?? v.vers, l) : v.age ? ageDit(v.age, l) : "";

	var avis = { ancien: (_) => {} };
	var surAncienne = (le) => avis.ancien(le);

	var debutOnglet = async (id, vieux = SIX) => {
		const g = await relire(`onglet:${id}`);
		return g && Date.now() - g.le < vieux ? g.v : lireAvec(`debut:${id}`, vieux, () => youtube("playlists", {
			chaine: id,
			lang: uiLang
		}), surAncienne);
	};
	var ongletDe$1 = async (id, age) => {
		const cle = `onglet:${id}`;
		return lireAvec(cle, age ?? ((await relire(cle))?.v.coupe ? DEMI$1 / 6 : SIX), async () => {
			const lu = await debutOnglet(id);
			const o = {
				...lu,
				playlists: [...lu.playlists],
				coupe: false
			};
			for (let n = 0; o.suite && n < 3; n++) {
				const p = await youtube("playlists", {
					suite: o.suite,
					lang: uiLang
				}).catch(() => void 0);
				if (!p) {
					o.coupe = true;
					break;
				}
				o.playlists.push(...p.playlists.filter((x) => !o.playlists.some((y) => y.id === x.id)));
				o.suite = p.suite;
			}
			return o;
		}, surAncienne);
	};
	var listeDe = (id, vieux = SIX) => lireAvec(`liste:${id}`, vieux, () => youtube("liste", {
		id,
		lang: uiLang
	}), surAncienne);

	var rythme = (f) => {
		const age = Date.now() - Math.max(0, ...f.map((e) => e.publishedAt));
		return age < 14 * JOUR$7 ? DEMI$1 : age < 60 * JOUR$7 ? 3 * H$2 : SIX;
	};
	var fluxListe = async (liste, age) => {
		const g = await relire(`flux:${liste}`);
		return lireAvec(`flux:${liste}`, age ?? (g ? rythme(g.v) : DEMI$1), () => youtube("flux", { liste }));
	};
	async function fluxDe(chaine, age) {
		const [a, b] = await Promise.all([misesEnLigne(chaine, age), directsDe(chaine, age)]);
		return [...new Map([...a, ...b].map((e) => [e.id, e])).values()].sort((x, y) => y.publishedAt - x.publishedAt);
	}

	async function datesDe(liste, de, age) {
		const flux = await Promise.all([de.id ? fluxDe(de.id, age).catch(() => []) : [], de.partielle ? fluxListe(liste, age).catch(() => []) : []]);
		return new Map(flux.flat().map((e) => [e.id, e]));
	}

	var finies = (l) => l.some((v) => v.duration) ? l.filter((v) => v.duration) : l;
	var enVideo = (v, dates) => {
		const e = dates.get(v.id);
		return {
			id: v.id,
			titre: v.title,
			duree: v.duration,
			le: e?.publishedAt,
			age: v.age,
			ecrites: e?.ecrites
		};
	};
	var agePresume = (v, maintenant) => {
		if (v.le) return maintenant - v.le;
		const a = v.age ? parseAge(v.age) : void 0;
		return a ? a.from : 1e400;
	};

	function dater(videos, maj) {
		const maintenant = Date.now();
		const derniere = videos.reduce((a, b) => agePresume(b, maintenant) < agePresume(a, maintenant) ? b : a);
		const jour = jourDe(maj);
		const exacte = derniere.le && (jour === void 0 || derniere.le > jour - JOUR$7 && derniere.le < jour + 2 * JOUR$7) ? derniere.le : void 0;
		return {
			derniere,
			exacte: exacte !== void 0,
			tri: exacte ?? jour ?? 0,
			quand: quandListe(exacte !== void 0, exacte ?? jour ?? 0),
			sure: jour === void 0 || agePresume(derniere, maintenant) < maintenant - jour + 3 * JOUR$7
		};
	}

	async function detail(p, de, age) {
		const [liste, dates] = await Promise.all([listeDe(p.id, age), datesDe(p.id, de, age)]);
		const toutes = finies(liste.videos).map((v) => enVideo(v, dates));
		const melee = /^UU(?!L[FV])/.test(p.id);
		const videos = melee ? toutes.filter((v) => v.duree === void 0 || v.duree > 180) : toutes;
		if (!videos.length || videos.every((v) => v.duree !== void 0 && v.duree <= 180)) return void 0;
		const { sure, ...date } = dater(videos, liste.maj);
		const out = {
			id: p.id,
			titre: p.titre || (liste.title ?? ""),
			nombre: melee ? void 0 : liste.total ?? p.nombre,
			videos,
			suite: liste.continuation,
			maj: liste.maj,
			...date,
			vignette: date.derniere?.id ?? p.vignette
		};
		return !sure && out.suite ? completer(out, de, age).catch(() => out) : out;
	}

	var completer = (p, de, age) => p.suite ? lireSuite(p, p.suite, 9, de, age) : Promise.resolve(p);

	var continuer = (p, de) => {
		const jeton = p.suite ?? p.encore;
		return jeton ? lireSuite(p, jeton, 2, de) : Promise.resolve(p);
	};

	var pagesDe = (id, connues, depart, pages, vieux = SIX) => lireAvec(`fin:${id}:${connues}:${pages}`, vieux, async () => {
		const out = [];
		let jeton = depart;
		for (let n = 0; jeton && n < pages; n++) {
			const page = await youtube("list", {
				target: { continuation: jeton },
				lang: uiLang
			});
			out.push(...page.videos);
			jeton = page.continuation;
		}
		return {
			videos: out,
			encore: jeton
		};
	}, surAncienne);
	async function lireSuite(p, depart, pages, de, age) {
		const lu = await pagesDe(p.id, p.videos.length, depart, pages, age);
		const dates = await datesDe(p.id, de, age);
		const connus = new Set(p.videos.map((v) => v.id));
		const videos = [...p.videos];
		for (const v of finies(lu.videos)) if (!connus.has(v.id) && !(p.id.startsWith("UU") && v.duration <= 180)) {
			connus.add(v.id);
			videos.push(enVideo(v, dates));
		}
		const { sure: _, ...date } = dater(videos, p.maj);
		return {
			...p,
			videos,
			suite: void 0,
			encore: lu.encore,
			...date,
			vignette: date.derniere?.id ?? p.vignette
		};
	}

	var versLaFin = (l) => {
		const m = Date.now();
		return l.length > 1 && agePresume(l[0], m) > agePresume(l.at(-1), m);
	};

	var jusquAuBout = async (p, de, age) => p.suite && versLaFin(p.videos) ? completer(p, de, age) : p;

	function recentes(videos) {
		const maintenant = Date.now();
		const ages = new Map(videos.map((v) => [v.id, agePresume(v, maintenant)]));
		const premier = ages.get(videos[0]?.id ?? "") ?? 0;
		return ((ages.get(videos.at(-1)?.id ?? "") ?? 0) < premier ? videos.toReversed() : [...videos]).sort((a, b) => {
			const x = ages.get(a.id), y = ages.get(b.id);
			return x === y ? 0 : x - y;
		});
	}

	var directsDe = (chaine, age) => fluxListe(`UULV${chaine.slice(2)}`, age);
	var misesEnLigne = (chaine, age) => fluxListe(`UULF${chaine.slice(2)}`, age);

	var listeEntiere = async (chaine, age) => {
		const [v, d] = await Promise.all([misesEnLigne(chaine, age), directsDe(chaine, age)]);
		return `${v.length && !d.length ? "UULF" : "UU"}${chaine.slice(2)}`;
	};

	async function ouvrirSource(s, age) {
		if (s.genre === "playlist") {
			const l = await listeDe(s.id, age);
			return {
				id: l.chaine ?? "",
				titre: l.title || s.titre,
				playlists: [{
					id: s.id,
					titre: l.title || s.titre,
					nombre: l.total
				}],
				partielle: true
			};
		}
		const o = await ongletDe$1(s.id, age);
		const promises = s.partielle ? o.playlists.filter((p) => listeVod(p.titre)) : o.playlists;
		const tetes = await Promise.all(promises.slice(0, 3).map(async (p) => ({
			id: p.id,
			videos: (await listeDe(p.id, age).catch(() => void 0))?.videos
		})));
		const creuses = new Set(tetes.filter(({ videos }) => videos && !videos.some((v) => v.duration === void 0 || v.duration > 180)).map((t) => t.id));
		const playlists = promises.filter((p) => !creuses.has(p.id));
		const rangees = new Set(tetes.flatMap((t) => t.videos?.map((v) => v.id) ?? []));
		const orphelines = (flux) => flux.slice(0, 5).filter((e) => !rangees.has(e.id)).length;
		const directs = (await directsDe(s.id, age)).toSorted((a, b) => b.publishedAt - a.publishedAt);
		const enTete = [], enQueue = [];
		const recentes = !s.partielle && playlists.length ? await fluxDe(s.id, age) : [];
		if (recentes.length && orphelines(recentes) === Math.min(5, recentes.length)) enTete.push({
			id: await listeEntiere(s.id, age),
			titre: ""
		});
		else if (directs.length && (s.partielle || playlists.length) && orphelines(directs) * 2 > Math.min(5, directs.length)) (!s.partielle && Date.now() - directs[0].publishedAt > 90 * JOUR$7 ? enQueue : enTete).push({
			id: `UULV${s.id.slice(2)}`,
			titre: ""
		});
		return {
			id: s.id,
			titre: o.chaine?.titre || s.titre,
			playlists: [
				...enTete,
				...playlists,
				...enQueue
			],
			partielle: s.partielle
		};
	}
	var lirePlaylist = (p, de, age) => detail(p, de, age);

	var estToutes = (id) => /^UU(?!LV)/.test(id);

	async function toutesLesVideos(chaine, age) {
		const id = await listeEntiere(chaine, age);
		const lire = (id) => detail({
			id,
			titre: ""
		}, { id: chaine }, age).catch((e) => {
			if (kindOf(e) === "missing") return void 0;
			throw e;
		});
		return await lire(id) ?? (id.startsWith("UULF") ? lire(`UU${chaine.slice(2)}`) : void 0);
	}

	async function dernieres(s, combien, manque = () => {}, age) {
		if (s.genre === "chaine" && !s.partielle) return dernieresDeChaine(s.id, combien, manque, age);
		const yt = await ouvrirSource(s, age);
		const out =   new Map();
		for (const p of await Promise.all(yt.playlists.slice(0, 3).map((l) => detail(l, yt, age)))) for (const v of p?.videos ?? []) if (v.le && v.le <= Date.now() && (v.duree ?? 0) > 180) out.set(v.id, v);
		return [...out.values()].sort((a, b) => b.le - a.le).slice(0, combien);
	}

	var derniereHeure = async (s) => (s.genre === "chaine" && !s.partielle ? (await fluxDe(s.id))[0]?.publishedAt : (await dernieres(s, 1))[0]?.le) ?? 0;

	async function dernieresDeChaine(chaine, combien, manque, age) {
		const tete = (await fluxDe(chaine, age)).filter((e) => e.publishedAt <= Date.now()).slice(0, combien + 3);
		if (!tete.length) return [];
		const cle = `durees:${chaine}`;
		let durees = (await relire(cle))?.v ?? {};
		if (age !== -1 && tete.some((e) => durees[e.id] === void 0)) try {
			durees = await lireAvec(`${cle}:${tete[0].id}`, DEMI$1, async () => {
				const l = await youtube("list", {
					target: { listId: await listeEntiere(chaine) },
					lang: uiLang
				});
				return Object.fromEntries(l.videos.flatMap((v) => v.duration ? [[v.id, v.duration]] : []));
			});
			if (Object.keys(durees).length) await garder(cle, durees);
		} catch (e) {
			manque(e);
		}
		return tete.filter((e) => (durees[e.id] ?? 0) > 180).slice(0, combien).map((e) => ({
			id: e.id,
			titre: e.title,
			le: e.publishedAt,
			duree: durees[e.id],
			ecrites: e.ecrites
		}));
	}

	async function rangees$1(s, videos, parmi) {
		if (s.genre === "playlist") {
			const { playlists: [p] } = await ouvrirSource(s);
			return new Map(videos.map((v) => [v.id, p]));
		}
		const ou =   new Map();
		const le = Math.max(...videos.map((v) => v.le)), age = Date.now() - le;
		let vieux = Math.min(SIX, age / 2);
		const playlists = parmi ?? (await debutOnglet(s.id, vieux)).playlists;
		for (const p of playlists.slice(0, 8)) {
			const l = await listeDe(p.id, vieux).catch(() => void 0);
			if (!l) continue;
			const jour = jourDe(l.maj), immobile = jour !== void 0 && jour + 2 * JOUR$7 < le;
			const noter = (lues) => {
				for (const v of videos) if (!ou.has(v.id) && lues.some((x) => x.id === v.id)) ou.set(v.id, p);
				return ou.size === videos.length;
			};
			if (noter(l.videos)) break;
			if (l.continuation && !immobile && versLaFin(l.videos.map((v) => enVideo(v,   new Map())))) {
				if (noter((await pagesDe(p.id, finies(l.videos).length, l.continuation, 9, vieux).catch(() => void 0))?.videos ?? [])) break;
			}
			if (immobile) vieux = age;
		}
		return ou;
	}

	var Pilote = class {

		ensembles =   new Map();

		ouvrir = () => {};
		surFin = () => {};

		surTemps = () => {};

		second;
		#refus =   state(false);
		get refus() {
			return get(this.#refus);
		}
		set refus(value) {
			set(this.#refus, value, true);
		}
		#demarre =   state(false);
		get demarre() {
			return get(this.#demarre);
		}
		set demarre(value) {
			set(this.#demarre, value, true);
		}
		temps = 0;
		colonne;
		page = { kind: "other" };
		pont;
		derniere;
		reperes;
		extrait = false;
		relier(c) {
			this.colonne = c;
			c.page(this.page);
		}

		montrer(page) {
			if (JSON.stringify(page) === JSON.stringify(this.page)) return;
			this.page = page;
			this.colonne?.page(page);
		}

		tenir(cadre) {
			this.pont?.fermer();
			this.refus = this.demarre = false;
			this.temps = 0;
			const pont = new Pont(cadre, (n) => this.recevoir(n), () => {
				if (this.reperes) pont.demander("marks", { times: this.reperes }).catch(() => {});
				this.derniere?.();
				this.derniere = void 0;
				this.second?.pret();
			});
			this.pont = pont;
			return () => {
				pont.fermer();
				if (this.pont === pont) this.pont = void 0;
				this.derniere = this.reperes = void 0;
				this.extrait = false;
			};
		}
		recevoir(n) {
			if (n.event === "time") {
				if (!this.demarre && this.reperes) this.pont?.demander("marks", { times: this.reperes }).catch(() => {});
				this.demarre = true;
				this.temps = n.time;
				this.refus = false;
				if (!this.extrait) this.surTemps(n.time);
				this.colonne?.temps(n.time);
			} else if (n.event === "etat") this.second?.etat(n);
			else if (n.event === "fin") {
				if (!this.extrait) this.surFin();
			} else if (n.event === "refus") this.refus = true;
			else if (n.event !== "geste") {
				this.extrait = false;
				this.colonne?.extrait(n.event);
			}
		}

		regler(methode, p) {
			if (this.pont?.pret) this.pont.demander(methode, p).catch(() => {});
		}
		commander(methode, p) {
			if (methode === "marks") this.reperes = p.times;
			else this.extrait = methode === "segment";
			const { pont } = this;
			if (!pont) return;
			const faire = () => void pont.demander(methode, p).catch(() => {});
			if (pont.pret) faire();
			else if (methode !== "marks") this.derniere = methode === "stop" ? void 0 : faire;
		}
	};
	var pilote = new Pilote();

	var Colonne = class {
		#montee =   state(false);
		get montee() {
			return get(this.#montee);
		}
		set montee(value) {
			set(this.#montee, value, true);
		}
		#ouverte =   state(false);
		get ouverte() {
			return get(this.#ouverte);
		}
		set ouverte(value) {
			set(this.#ouverte, value, true);
		}
		#repliee =   state(proxy(lireRepli()));
		get repliee() {
			return get(this.#repliee);
		}
		set repliee(value) {
			set(this.#repliee, value, true);
		}
		#demande =   state();
		get demande() {
			return get(this.#demande);
		}
		set demande(value) {
			set(this.#demande, value);
		}
		origines =   new Map();
		login;
		#fouille =   state();
		get fouille() {
			return get(this.#fouille);
		}
		set fouille(value) {
			set(this.#fouille, value);
		}
		#prises =   state(  new Set());
		get prises() {
			return get(this.#prises);
		}
		set prises(value) {
			set(this.#prises, value);
		}
		#ratees =   state(0);
		get ratees() {
			return get(this.#ratees);
		}
		set ratees(value) {
			set(this.#ratees, value, true);
		}
		#nouvelles =   user_derived(() => {
			const { fouille: f, prises } = this;
			return (f?.playlists?.().filter((l) => !prises.has(l.playlist.id)).length ?? 0) + (f?.videos?.().filter((x) => !prises.has(x.video.id)).length ?? 0);
		});
		get nouvelles() {
			return get(this.#nouvelles);
		}
		set nouvelles(value) {
			set(this.#nouvelles, value);
		}
		prendre(ids) {
			this.prises =   new Set([...this.prises, ...ids]);
		}

		suivante(f) {
			const videos = f.videos?.().filter((x) => !this.prises.has(x.video.id));
			return videos?.length ? videos : f.playlists?.().find((l) => !this.prises.has(l.playlist.id));
		}
		replier(oui) {
			this.repliee = oui;
			try {
				localStorage.setItem("tse:repere:repliee", oui ? "oui" : "non");
			} catch {}
		}
		ouvrir(texte) {
			this.montee = this.ouverte = true;
			if (texte !== void 0) this.demande = { texte };
		}
		fermer() {
			this.ouverte = false;
		}
	};
	function lireRepli() {
		try {
			return localStorage.getItem("tse:repere:repliee") === "oui";
		} catch {
			return false;
		}
	}
	var colonne = new Colonne();
	var rang = 0;

	function fouillerPlusieurs(f, texte) {
		const cle = `ens:${++rang}`;
		const fin = {
			title: f.titre,
			videos: []
		};
		pilote.ensembles.clear();
		pilote.ensembles.set(cle, async (n, signal) => {
			if (!n) {
				colonne.prises =   new Set();
				colonne.ratees = 0;
			}
			const suite = `${cle}#${n + 1}`;
			for (;;) {
				signal?.throwIfAborted();
				const l = colonne.suivante(f);
				if (Array.isArray(l)) {
					colonne.prendre(l.map((x) => x.video.id));
					for (const { login, video } of l) if (!colonne.origines.has(video.id)) colonne.origines.set(video.id, { login });
					return {
						title: f.titre,
						continuation: suite,
						videos: l.map((x) => brute(x.video))
					};
				}
				if (l) {
					colonne.prendre([l.playlist.id]);
					const lue = "videos" in l.playlist ? l.playlist : await lirePlaylist(l.playlist, l.de).catch(() => null);
					const p = lue && await completer(lue, l.de).catch(() => null);
					signal?.throwIfAborted();
					if (lue === null || p === null) colonne.ratees++;
					const videos = (p ?? lue)?.videos ?? [];
					for (const v of videos) if (!colonne.origines.has(v.id)) colonne.origines.set(v.id, {
						login: l.login,
						liste: l.playlist.id
					});
					return {
						title: f.titre,
						continuation: suite,
						videos: videos.map(brute)
					};
				}
				if (!f.remplit?.()) return fin;
				await new Promise((r) => setTimeout(r, 250));
			}
		});
		colonne.fouille = f;
		colonne.login = void 0;
		colonne.ouvrir(texte);
		pilote.montrer({
			kind: "playlist",
			listId: cle,
			title: f.titre
		});
	}
	var brute = (v) => ({
		id: v.id,
		title: v.titre,
		duration: v.duree,
		publishedAt: v.le,
		age: v.age
	});
	function fouillerListe(login, id, titre, texte) {
		colonne.login = login;
		colonne.ouvrir(texte);
		pilote.montrer({
			kind: "playlist",
			listId: id,
			title: titre
		});
	}
	function fouillerChaine(login, id, titre, texte) {
		colonne.login = login;
		colonne.ouvrir(texte);
		pilote.montrer({
			kind: "channel",
			id,
			title: titre
		});
	}

	var plat$1 = (t) => t.toLowerCase().normalize("NFKD").replace(/[^\p{L}\p{N}]/gu, "");

	var COMMUNS = /(?:live|direct)?stream(?:er|ing|s)?|lives?|vods?|replays?|rediff?(?:usion)?s?|twitch|youtube|gaming|games?|offici[ae]l(?:le)?|channel|cha[iî]ne|archives?/g;
	var utile = (t) => {
		const entier = plat$1(t);
		const reste = entier.replace(COMMUNS, "");
		return reste.length > 2 ? reste : entier;
	};

	function proche(a, b) {
		const n = Math.min(4, a.length, b.length);
		if (n < (/^[\0-\x7f]*$/.test(a + b) ? 3 : 2)) return false;
		for (let i = 0; i + n <= a.length; i++) if (b.includes(a.slice(i, i + n))) return true;
		return false;
	}

	var ressemble = (s, ...noms) => noms.some((x) => x && [s.login, s.nom].some((n) => proche(utile(n), utile(x))));

	var partagee = (s, twitch) => twitch.some((t) => t !== s.login);

	var RE_CHAINE = /^UC[\w-]{22}$/;
	var RE_LISTE = /^[A-Z]{2}[\w-]{8,60}$/;
	var CLE$9 = "tse:archives:liens";
	var lireChoix = () => {
		try {
			return JSON.parse(localStorage.getItem(CLE$9) ?? "{}") ?? {};
		} catch {
			return {};
		}
	};

	var prevenir$1 = () => {};
	var quandChoix = (f) => {
		prevenir$1 = (login) => f(login, true);
		window.addEventListener("storage", (e) => {
			if (e.key !== CLE$9) return;
			const lire = (s) => {
				try {
					return JSON.parse(s ?? "{}") ?? {};
				} catch {
					return {};
				}
			};
			const avant = lire(e.oldValue), apres = lire(e.newValue);
			for (const l of   new Set([...Object.keys(avant), ...Object.keys(apres)])) if (JSON.stringify(avant[l]) !== JSON.stringify(apres[l])) f(l, false);
		});
	};
	var ecrireChoix = (login, f) => {
		const t = lireChoix();
		const c = f(t[login] ?? {});
		if (c.vous || c.non?.length || c.choix) t[login] = c;
		else delete t[login];
		try {
			localStorage.setItem(CLE$9, JSON.stringify(t));
		} catch {}
		prevenir$1(login);
	};
	var ajouterLien = (login, s) => ecrireChoix(login, (c) => ({
		...c,
		vous: s,
		choix: void 0,
		non: c.non?.filter((x) => x !== s.id)
	}));
	var choisir$1 = (login, id) => ecrireChoix(login, (c) => ({
		...c,
		choix: id
	}));

	var retirer = (login, id) => ecrireChoix(login, (c) => c.vous?.id === id ? {
		...c,
		vous: void 0
	} : {
		...c,
		choix: void 0,
		non: [...  new Set([...c.non ?? [], id])]
	});

	function lireAdresse(brut) {
		const t = brut.trim();
		if (RE_CHAINE.test(t)) return {
			genre: "chaine",
			id: t
		};
		if (/^@[\p{L}\p{M}\p{N}_.·-]{2,60}$/u.test(t)) return lireAdresse(`${YOUTUBE}/${t}`);
		let u;
		try {
			u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`);
		} catch {
			return;
		}
		const hote = u.hostname.toLowerCase().replace(/^(www|m|music)\./, "");
		const liste = u.searchParams.get("list");
		if (liste && RE_LISTE.test(liste) && !/^(RD|WL|LL|LM)/.test(liste)) return {
			genre: "playlist",
			id: liste
		};
		if (hote === "youtu.be") {
			const v = u.pathname.slice(1).split("/")[0];
			return /^[\w-]{11}$/.test(v) ? {
				genre: "video",
				id: v
			} : void 0;
		}
		if (hote !== "youtube.com") return void 0;
		const v = u.pathname === "/watch" ? u.searchParams.get("v") : u.pathname.match(/^\/(?:shorts|live|embed)\/([\w-]{11})/)?.[1];
		if (v && /^[\w-]{11}$/.test(v)) return {
			genre: "video",
			id: v
		};
		const direct = u.pathname.match(/^\/channel\/(UC[\w-]{22})/);
		if (direct) return {
			genre: "chaine",
			id: direct[1]
		};
		const nom = u.pathname.match(/^\/((?:@|c\/|user\/)?[^/]+)/)?.[1];
		if (!nom || /^(watch|playlist|shorts|live|embed|results|feed|hashtag|channel|c|user)$/i.test(nom)) return void 0;
		return {
			genre: "demander",
			url: `${YOUTUBE}/${nom}`
		};
	}
	var MOIS$1 = 2592e6;

	async function resoudre(tape) {
		if (tape.genre !== "video" && tape.genre !== "demander") return tape;
		try {
			if (tape.genre === "video") {
				const { url } = await lireAvec(`auteur:${tape.id}`, MOIS$1, () => youtube("auteur", { video: tape.id }));
				const c = lireAdresse(url);
				return c && c.genre !== "video" ? resoudre(c) : void 0;
			}
			const r = await lireAvec(`adresse:${tape.url.toLowerCase()}`, MOIS$1, () => youtube("adresse", {
				url: tape.url,
				lang: uiLang
			}));
			return r.genre === "chaine" || r.genre === "playlist" ? {
				genre: r.genre,
				id: r.cle
			} : void 0;
		} catch (e) {
			if (e instanceof YoutubeError && e.kind === "missing") return void 0;
			throw e;
		}
	}
	var DEMI_JOUR = 432e5;

	var DOUTE = 6e5;
	var perdue = (e) => {
		if (e instanceof YoutubeError && e.kind === "missing") return void 0;
		throw e;
	};

	async function juger(x, principale = false) {
		if (x.genre === "playlist") {
			const l = await listeDe(x.id).catch(perdue);
			return l && {
				...x,
				titre: l.title || x.titre,
				vod: x.vod || listeVod(l.title ?? "")
			};
		}
		const o = await debutOnglet(x.id).catch(perdue);
		if (!o) return void 0;
		const titre = o.chaine?.titre || x.titre;
		const pseudo = o.chaine?.pseudo;
		const sure = x.vod || RE_VOD.test(titre) || RE_VOD.test(pseudo ?? "");
		const dite = !sure && !principale && ditVod(o.chaine?.description ?? "");
		let vod = sure || dite;
		if (!vod && !principale) {
			const flux = await misesEnLigne(x.id);
			vod = flux.length > 3 && flux.filter((e) => RE_VOD.test(e.title)).length * 2 >= flux.length;
		}
		if (vod) return {
			...x,
			titre,
			pseudo,
			vod,
			partielle: false,
			dite
		};
		const nommee = (l) => l.some((p) => listeVod(p.titre));
		const partielle = nommee(o.playlists) || (await directsDe(x.id)).length > 0 || !!o.suite && nommee((await ongletDe$1(x.id)).playlists);
		return {
			...x,
			titre,
			pseudo,
			vod,
			partielle,
			dite: false
		};
	}

	var estSienne = async (s, x) => x.genre === "playlist" || x.vod && !x.dite || ressemble(s, x.titre, x.pseudo) || (await renvoisDe(x.id)).twitch.includes(s.login);
	var renvoisDe = (chaine) => lireAvec(`renvois:${chaine}`, 7 * JOUR$6, () => youtube("renvois", {
		chaine,
		lang: uiLang
	}));

	async function citeSaPrincipale(s, id, connues) {
		for (const c of (await youtube("citees", {
			chaine: id,
			lang: uiLang
		})).slice(0, 4)) {
			const t = lireAdresse(c.url);
			const r = t && t.genre !== "video" ? await resoudre(t) : void 0;
			if (r?.genre !== "chaine" || r.id === id) continue;
			if (connues.has(r.id)) return true;
			const twitch = (await renvoisDe(r.id).catch(perdue))?.twitch ?? [];
			if (twitch.includes(s.login) && (!partagee(s, twitch) || ressemble(s, c.titre, decoder(c.url.replace(`https://www.youtube.com/`, ""))))) return true;
		}
		return false;
	}

	async function chercherVod(s, connues) {
		const parle = (c) => RE_VOD.test(`${c.titre} ${c.pseudo ?? ""}`) || ditVod(c.description ?? "");
		const candidates = (await youtube("cherche", {
			q: `${s.nom} VOD`,
			lang: uiLang
		})).filter((c) => !connues.has(c.id) && parle(c) && !nonOfficielle(`${c.titre} ${c.pseudo ?? ""} ${c.description ?? ""}`)).slice(0, 3);
		const noms = [s.login, s.nom].map(plat$1).filter(Boolean);
		const siennes = [];
		for (const c of candidates) {
			const r = await youtube("renvois", {
				chaine: c.id,
				lang: uiLang
			});
			if (nonOfficielle(r.description) || partagee(s, r.twitch) && !r.twitch.includes(s.login)) continue;
			if ((!r.twitch.length || partagee(s, r.twitch)) && !ressemble(s, c.titre, c.pseudo)) continue;
			if (!r.twitch.length && !await citeSaPrincipale(s, c.id, connues)) continue;
			const flux = await fluxDe(c.id);
			if (flux.length) siennes.push({
				x: {
					genre: "chaine",
					id: c.id,
					titre: c.titre,
					origine: "recherche",
					vod: true,
					dite: !RE_VOD.test(`${c.titre} ${c.pseudo ?? ""}`)
				},
				nommee: noms.some((n) => plat$1(c.titre).includes(n) || plat$1(c.pseudo ?? "").includes(n)),
				le: flux[0].publishedAt
			});
		}
		return siennes.sort((a, b) => Number(b.nommee) - Number(a.nommee) || b.le - a.le).map(({ x, nommee }) => ({
			...x,
			nommee
		}));
	}
	var JOUR$6 = 864e5;

	var ARRETEE = 90 * JOUR$6, VIVANTE = 30 * JOUR$6;
	var recente$1 = (flux, depuis) => flux.some((e) => Date.now() - e.publishedAt < depuis);

	async function lives(chaine) {
		if (recente$1(await misesEnLigne(chaine), VIVANTE)) {
			const durees = await lireAvec(`lives:${chaine}`, 7 * JOUR$6, async () => {
				const { videos } = await youtube("list", {
					target: { listId: `UULF${chaine.slice(2)}` },
					lang: uiLang
				});
				return videos.flatMap((v) => v.duration ? [v.duration] : []).slice(0, 15).sort((a, b) => a - b);
			});
			if (durees.length >= 8 && durees[Math.floor(durees.length / 4)] >= 3600 && durees[Math.floor(durees.length / 2)] >= 7200) return "entiers";
		}
		return recente$1(await directsDe(chaine), VIVANTE) ? "directs" : void 0;
	}

	async function trouver(s) {
		const out =   new Map();
		let manque;
		const rater = (e) => {
			if (kindOf(e) !== "missing") manque ??= e;
		};
		const lus = await Promise.all(s.liens.map(async (l) => {
			const t = lireAdresse(l.url);
			if (!t || t.genre === "video") return void 0;
			const r = await resoudre(t);
			return r && {
				...r,
				titre: l.titre,
				vod: l.vod
			};
		}));
		for (const r of lus) {
			if (!r) continue;
			const deja = out.get(r.id);
			if (deja) deja.vod ||= r.vod;
			else out.set(r.id, {
				...r,
				origine: "twitch"
			});
		}
		const liees = (await Promise.all([...out.values()].map((x) => juger(x)))).filter((x) => x !== void 0);
		const siennes = await Promise.all(liees.map((x) => estSienne(s, x)));
		out.clear();
		liees.forEach((x, i) => {
			if (siennes[i]) out.set(x.id, x);
		});
		const sure = () => [...out.values()].some((x) => x.vod && !x.dite);
		if (!sure()) for (const p of liees.filter((x) => x.genre === "chaine").slice(0, 2)) {
			const citees = await lireAvec(`citees:${p.id}`, 6048e5, () => youtube("citees", {
				chaine: p.id,
				lang: uiLang
			})).catch((e) => (rater(e), []));
			const mots = [s.login, s.nom].map(plat$1).filter((x) => x.length >= 3);
			for (const c of citees) {
				const nom = `${c.titre} ${decoder(c.url.replace(`${YOUTUBE}/`, ""))}`;
				if (!RE_VOD.test(nom) || !mots.some((m) => plat$1(nom).includes(m))) continue;
				const t = lireAdresse(c.url);
				const r = t && t.genre !== "video" ? await resoudre(t).catch(rater) : void 0;
				if (r && !out.has(r.id)) out.set(r.id, {
					...r,
					titre: c.titre,
					origine: "citee",
					vod: true
				});
			}
		}
		if (!sure()) {
			const trouvees = await lireAvec(`cherchee3:${s.login}`, 6048e5, () => chercherVod(s, new Set(out.keys()))).catch((e) => (rater(e), []));
			const deja = [...out.values()].some((x) => x.vod);
			for (const x of trouvees) if (!out.has(x.id) && (!deja || x.nommee && !x.dite)) out.set(x.id, x);
		}
		if (sure()) manque = void 0;
		if (sure()) for (const x of [...out.values()].filter((y) => y.dite && y.origine === "twitch")) {
			const j = await juger({
				...x,
				vod: false
			}, true);
			if (j) out.set(j.id, j);
			else out.delete(x.id);
		}
		const faites = [...out.values()].filter((x) => x.vod);
		if (faites.every((x) => x.genre === "chaine") && !(await Promise.all(faites.map((x) => fluxDe(x.id)))).some((f) => recente$1(f, ARRETEE))) await Promise.all([...out.values()].filter((y) => !y.vod && y.genre === "chaine" && y.origine === "twitch").map(async (x) => {
			const l = await lives(x.id);
			if (l === "entiers" || l && faites.length) out.set(x.id, {
				...x,
				releve: true,
				vod: l === "entiers",
				partielle: l !== "entiers"
			});
		}));
		return {
			sources: [...out.values()].filter((x) => x.vod || x.partielle),
			manque
		};
	}

	var CLE_TROUVEES = "sources8:";
	var duree = (l) => l?.some((x) => x.doute) ? DOUTE : DEMI_JOUR;

	var chercher = (s, vieux) => lireAvec(CLE_TROUVEES + s.login, vieux, async () => {
		const { sources, manque } = await trouver(s);
		if (!manque) return sources;
		if (!sources.length) throw manque;
		return sources.map((x) => ({
			...x,
			doute: true
		}));
	});
	var aRevoir =   new Map();
	var revoit = false;

	var DERRIERE = 2;
	var surChange = () => {};
	var quandChange = (f) => {
		surChange = f;
	};
	async function revoir() {
		if (revoit) return;
		revoit = true;
		const change = [];
		await navigator.locks.request("tse-archives-sources", { ifAvailable: true }, async (verrou) => {
			if (!verrou) return aRevoir.clear();
			await Promise.all(Array.from({ length: DERRIERE }, async () => {
				for (let [x] = aRevoir; x; [x] = aRevoir) {
					const [login, s] = x;
					aRevoir.delete(login);
					await calme();
					const avant = await sourceSue(login);
					try {
						await chercher(await (await fiches([login], true)).get(login) ?? s, duree((await relire(CLE_TROUVEES + login, true))?.v));
						if (!meme(avant, await sourceSue(login))) change.push(login);
					} catch {}
				}
			}));
		}).catch(() => {});
		revoit = false;
		if (change.length) surChange(change);
	}

	var sourceSue = async (login) => ordonnees(lireChoix()[login], siennes(login, await dejaTrouvees(login) ?? []))[0];
	var meme = (a, b) => a?.id === b?.id && !a?.partielle === !b?.partielle;
	var siennes = (login, auto) => {
		const c = lireChoix()[login] ?? {};
		return [...c.vous ? [c.vous] : [], ...auto.filter((x) => !c.non?.includes(x.id) && x.id !== c.vous?.id)];
	};

	async function sourcesDe(s) {
		const c = lireChoix()[s.login] ?? {};
		const g = await relire(CLE_TROUVEES + s.login);
		let auto = g?.v ?? [];
		if (g) {
			if (Date.now() - g.le >= duree(g.v)) {
				aRevoir.set(s.login, s);
				revoir();
			}
		} else try {
			auto = await chercher(s, DEMI_JOUR);
		} catch (e) {
			if (!c.vous) throw e;
		}
		return ordonnees(c, siennes(s.login, auto));
	}

	function ordonnees(c, sources) {
		const rang = (x) => x.id === c?.choix ? 0 : x.origine === "vous" || x.origine === "confirmee" ? 1 : x.releve ? 2 : x.vod ? 3 : /princip|\bmain\b/i.test(x.titre) ? 4 : 5;
		return sources.map((x, i) => ({
			x,
			i
		})).sort((a, b) => rang(a.x) - rang(b.x) || a.i - b.i).map(({ x }) => x);
	}
	var oublierSources = (login) => oublier(CLE_TROUVEES + login);

	var dejaTrouvees = async (login) => (await relire(CLE_TROUVEES + login))?.v;

	var sourcesConnues = async (login) => {
		const c = lireChoix()[login];
		if (c?.vous) return true;
		const g = await dejaTrouvees(login);
		return g && g.some((x) => !c?.non?.includes(x.id));
	};

	var Acces = class {
		#etat =   state("attente");
		get etat() {
			return get(this.#etat);
		}
		set etat(value) {
			set(this.#etat, value, true);
		}
		#coupee =   state(false);
		get coupee() {
			return get(this.#coupee);
		}
		set coupee(value) {
			set(this.#coupee, value, true);
		}
		#version =   state(0);
		get version() {
			return get(this.#version);
		}
		set version(value) {
			set(this.#version, value, true);
		}
	};
	var acces = new Acces();
	async function fiche$1(login) {
		const streamer = (await streamers([login])).get(login);
		return {
			streamer,
			sources: streamer ? await sourcesDe(streamer) : []
		};
	}

	function borner$1(f, p) {
		if (!f.reste.length) return -1e400;
		if (!p) return f.borne;
		const dedans = new Set(p.videos.map((v) => v.id));
		const avant = f.flux.length;
		f.flux = f.flux.filter((e) => !dedans.has(e.id));
		f.sec = f.flux.length < avant ? 0 : f.sec + 1;
		f.dates.push(p.tri);
		if (f.dates.length < 3) return f.borne;
		const cherchee = f.sec < 6 ? f.flux[0]?.publishedAt ?? -1e400 : -1e400;
		return Math.min(f.borne, Math.max(cherchee, ...f.dates.slice(-2)));
	}

	var DE_FRONT = 16;

	var LECTURES$2 = 8;

	function choisir(connues, neuves, enVol) {
		const libre = (f) => !enVol.has(f);
		const deConnues = [...enVol.values()].filter((neuve) => !neuve).length;
		const connue = connues.find(libre), neuve = neuves.find(libre);
		return deConnues < 2 ? connue ?? neuve : neuve ?? connue;
	}
	var memes = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

	async function parcourir(liste, faire, continuer = () => true) {
		const reste = liste[Symbol.iterator]();
		await Promise.all(Array.from({ length: DE_FRONT }, async () => {
			for (let n = reste.next(); !n.done && continuer(); n = reste.next()) await faire(n.value);
		}));
	}
	var ECRAN_VIDEOS = "ecran:videos", ECRAN_LISTES = "ecran:playlists";

	var ECRAN = 12;

	var GARDEES$2 = 48;

	async function encoreVraies(cartes) {
		const logins = [...new Set(cartes.map((c) => c.streamer.login))].filter(suit);
		const sues = new Map(await Promise.all(logins.map(async (l) => [l, await sourceSue(l)])));
		return cartes.filter((c) => sues.get(c.streamer.login) && meme(c.source, sues.get(c.streamer.login)));
	}

	var Accueil = class {
		#cartes =   state([]);
		get cartes() {
			return get(this.#cartes);
		}
		set cartes(value) {
			set(this.#cartes, value);
		}
		#videos =   state([]);
		get videos() {
			return get(this.#videos);
		}
		set videos(value) {
			set(this.#videos, value);
		}
		#voulu =   state(0);
		get voulu() {
			return get(this.#voulu);
		}
		set voulu(value) {
			set(this.#voulu, value, true);
		}
		#vouluVideos =   state(0);
		get vouluVideos() {
			return get(this.#vouluVideos);
		}
		set vouluVideos(value) {
			set(this.#vouluVideos, value, true);
		}
		#suivies =   state(0);
		get suivies() {
			return get(this.#suivies);
		}
		set suivies(value) {
			set(this.#suivies, value, true);
		}
		#cherchees =   state(0);
		get cherchees() {
			return get(this.#cherchees);
		}
		set cherchees(value) {
			set(this.#cherchees, value, true);
		}
		#trouvees =   state(0);
		get trouvees() {
			return get(this.#trouvees);
		}
		set trouvees(value) {
			set(this.#trouvees, value, true);
		}
		#connues =   state();
		get connues() {
			return get(this.#connues);
		}
		set connues(value) {
			set(this.#connues, value);
		}
		#cherche =   state(false);
		get cherche() {
			return get(this.#cherche);
		}
		set cherche(value) {
			set(this.#cherche, value, true);
		}
		#occupe =   state(false);
		get occupe() {
			return get(this.#occupe);
		}
		set occupe(value) {
			set(this.#occupe, value, true);
		}
		#occupeVideos =   state(false);
		get occupeVideos() {
			return get(this.#occupeVideos);
		}
		set occupeVideos(value) {
			set(this.#occupeVideos, value, true);
		}
		#fini =   state(false);
		get fini() {
			return get(this.#fini);
		}
		set fini(value) {
			set(this.#fini, value, true);
		}
		#finiVideos =   state(false);
		get finiVideos() {
			return get(this.#finiVideos);
		}
		set finiVideos(value) {
			set(this.#finiVideos, value, true);
		}
		#panne =   state();
		get panne() {
			return get(this.#panne);
		}
		set panne(value) {
			set(this.#panne, value, true);
		}
		#muettes =   state([]);
		get muettes() {
			return get(this.#muettes);
		}
		set muettes(value) {
			set(this.#muettes, value);
		}
		vus =   new Set();
		ids =   new Set();
		files = [];
		toutes = [];
		toutesVideos = [];
		posees =   new Set();
		etablies =   new Set();
		montrees =   new Set();
		attendVideos =   new Set();
		anciennes =   new Set();
		memoire;
		gardeLe =   new Map();
		#tour =   state(0);
		get tour() {
			return get(this.#tour);
		}
		set tour(value) {
			set(this.#tour, value, true);
		}
		oublier() {
			this.tour++;
			this.vus.clear();
			this.ids.clear();
			this.posees.clear();
			this.etablies.clear();
			this.montrees.clear();
			this.files = [];
			this.toutes = [];
			this.toutesVideos = [];
			this.attendVideos.clear();
			this.anciennes.clear();
			this.memoire = void 0;
			this.gardeLe.clear();
			this.cartes = [];
			this.videos = [];
			this.connues = void 0;
			this.voulu = this.vouluVideos = this.suivies = this.cherchees = this.trouvees = 0;
			this.cherche = this.fini = this.finiVideos = this.occupe = this.occupeVideos = false;
			this.panne = void 0;
			this.muettes = [];
			this.reveiller();
			this.pas = this.pasVideos = void 0;
		}

		souvenir() {
			const { tour } = this;
			return this.memoire ??= (async () => {
				const [v, l, b] = await Promise.all([
					relire(ECRAN_VIDEOS, true),
					relire(ECRAN_LISTES, true),
					barreGardee()
				]);
				const [videos, listes] = await Promise.all([encoreVraies([...b?.v.cartes ?? [], ...v?.v.cartes ?? []]), encoreVraies(l?.v.cartes ?? [])]);
				if (tour !== this.tour) return;
				this.toutesVideos = [...new Map(videos.map(({ streamer, source, video }) => [video.id, {
					streamer,
					source,
					video
				}])).values()];
				this.toutes = listes.map((c) => ({
					...c,
					playlist: sortir(c.playlist)
				}));
				for (const cle of [...this.toutesVideos.map((c) => c.video.id), ...this.toutes.map((c) => c.playlist.id)]) {
					this.anciennes.add(cle);
					this.posees.add(cle);
				}
				this.connues = [v?.v, l?.v].find((x) => x?.suivies);
			})();
		}

		lacher(login, video, liste) {
			this.toutesVideos = this.toutesVideos.filter((c) => c.streamer.login !== login || !this.anciennes.has(c.video.id) || !video(c));
			this.toutes = this.toutes.filter((c) => c.streamer.login !== login || !this.anciennes.has(c.playlist.id) || !liste(c));
		}

		aGarder(cle, n, etabli) {
			const t = performance.now();
			if (etabli ? !n : n < ECRAN || !!this.connues || t - (this.gardeLe.get(cle) ?? -1e400) < 3e3) return false;
			this.gardeLe.set(cle, t);
			return true;
		}
		enregistrer(cle, cartes) {
			garder(cle, {
				cartes: cartes.slice(0, GARDEES$2),
				suivies: this.cherche ? 0 : this.suivies,
				trouvees: this.trouvees
			});
		}

		pas;
		pasVideos;
		reveiller() {
			this.pas?.();
			this.pasVideos?.();
		}

		visibles(lues, cle, heure, limite, voulu, etabli, avant) {
			const out = lues.filter((c, i) => this.etablies.has(cle(c)) || (etabli ? heure(c) >= limite : i < voulu && (i < Math.max(avant, ECRAN) || heure(c) >= limite || this.posees.has(cle(c)))));
			const n = Math.max(voulu, out.findLastIndex((c) => this.montrees.has(cle(c))) + 1);
			if (etabli) {
				this.posees.clear();
				for (const c of out) this.etablies.add(cle(c));
				for (const c of out.slice(0, n)) this.montrees.add(cle(c));
			} else for (const c of out) this.posees.add(cle(c));
			return [out, n];
		}
		rater(login, e, nom = login) {
			const k = kindOf(e);
			if (k === "missing") return;
			this.panne = k;
			if (!this.muettes.some((x) => x.login === login)) this.muettes = [...this.muettes, {
				login,
				nom
			}];
		}
		async examiner(login, fiche, tour) {
			let streamer;
			try {
				streamer = await fiche;
				const source = streamer && (await sourcesDe(streamer))[0];
				if (tour !== this.tour) return;
				if (!source || this.ids.has(source.id)) return this.lacher(login, () => true, () => true);
				this.ids.add(source.id);
				const f = {
					streamer,
					source,
					borne: 1e400,
					flux: [],
					dates: [],
					sec: 0
				};
				if (source.genre === "chaine" && !source.partielle) {
					const flux = await fluxDe(source.id).catch(() => void 0);
					if (flux) {
						f.flux = flux;
						f.borne = f.tete = flux[0]?.publishedAt ?? 0;
					}
					if (tour !== this.tour) return;
					if (flux?.length) {
						const la = new Set(flux.map((e) => e.id)), fin = flux.at(-1).publishedAt;
						this.lacher(login, (c) => !la.has(c.video.id) && c.video.le >= fin, () => false);
					}
				}
				if (tour !== this.tour) return;
				this.trouvees++;
				this.files.push(f);
				this.attendVideos.add(f);
			} catch (e) {
				if (tour === this.tour) this.rater(login, e, streamer?.nom);
			}
		}

		async chercher() {
			if (this.cherche) return;
			const { tour } = this;
			const actif = () => tour === this.tour;
			const nouvelles = () => suivies().filter((l) => !this.vus.has(l)).slice(0, 600 - this.vus.size);
			let neufs = nouvelles();
			if (!neufs.length) return;
			this.cherche = true;
			this.fini = this.finiVideos = false;
			await this.souvenir();
			if (!actif()) return;
			const montrees = new Set([...this.toutesVideos, ...this.toutes].map((c) => c.streamer.login));
			for (; neufs.length; neufs = nouvelles()) {
				for (const l of neufs) this.vus.add(l);
				this.suivies = this.vus.size;
				const [gens, connues] = await Promise.all([fiches(neufs), Promise.all(neufs.map(dejaTrouvees))]);
				if (!actif()) return;
				const rang = new Map(neufs.map((l, i) => [l, montrees.has(l) ? 0 : connues[i] ? 1 : 2]));
				await parcourir(neufs.toSorted((a, b) => rang.get(a) - rang.get(b)), async (l) => {
					await this.examiner(l, gens.get(l) ?? Promise.resolve(void 0), tour);
					if (!actif()) return;
					this.cherchees++;
					this.reveiller();
				}, actif);
				if (!actif()) return;
			}
			await this.rappeler(actif, tour);
			if (!actif()) return;
			this.cherche = false;
			this.reveiller();
		}

		async rappeler(actif, tour) {
			const muettes = this.muettes.map((x) => x.login);
			if (!muettes.length || this.panne === "blocked") return;
			await new Promise((r) => setTimeout(r, 3e3));
			if (!actif()) return;
			this.muettes = [];
			this.panne = void 0;
			for (const f of this.files.filter((x) => muettes.includes(x.streamer.login))) {
				this.ids.delete(f.source.id);
				this.attendVideos.delete(f);
				this.trouvees--;
			}
			this.files = this.files.filter((x) => !muettes.includes(x.streamer.login));
			const gens = await fiches(muettes);
			await parcourir(muettes, (l) => this.examiner(l, gens.get(l), tour), actif);
		}

		suivre(videos) {
			if (this.cherche || this.vus.size >= 600 || !suivies().some((l) => !this.vus.has(l))) return;
			videos ? this.voirVideos(this.vouluVideos) : this.voir(this.voulu);
		}

		async avancer(f, tour) {
			const { login } = f.streamer;
			const poser = (p) => {
				if (!p || tour !== this.tour) return;
				this.lacher(login, () => false, (c) => c.playlist.id === p.id);
				if (!this.toutes.some((c) => c.playlist.id === p.id)) {
					this.anciennes.delete(p.id);
					this.toutes.push({
						streamer: f.streamer,
						source: f.source,
						chaineYT: f.chaineYT,
						playlist: p
					});
				}
			};
			try {
				if (!f.reste) {
					f.chaineYT = await ouvrirSource(f.source);
					f.reste = [...f.chaineYT.playlists];
					const la = new Set(f.reste.map((p) => p.id));
					if (tour === this.tour) this.lacher(login, () => false, (c) => !la.has(c.playlist.id) && !estToutes(c.playlist.id));
				}
				for (const p of await Promise.all(f.reste.splice(0, Math.max(1, 3 - f.dates.length)).map((l) => lirePlaylist(l, f.chaineYT)))) {
					if (p) f.garnie = true;
					poser(p);
					f.borne = borner$1(f, p);
				}
				if (f.reste.length) return;
				f.borne = -1e400;
				if (!f.garnie && f.source.genre === "chaine" && !f.source.partielle) poser(await toutesLesVideos(f.source.id));
				if (tour === this.tour) this.lacher(login, () => false, () => true);
			} catch (e) {
				f.borne = -1e400;
				if (tour === this.tour) this.rater(f.streamer.login, e, f.streamer.nom);
			}
		}

		async voir(combien) {
			this.voulu = Math.max(this.voulu, combien);
			this.chercher();
			if (this.occupe) return void this.pas?.();
			this.occupe = true;
			const { tour } = this;
			await this.souvenir();
			if (tour !== this.tour) return;
			await new Promise((fin) => {
				const enVol =   new Map();
				const pas = this.pas = () => {
					if (tour !== this.tour) return fin();
					const ouvertes = this.files.filter((f) => f.borne > -1e400);
					const neuves = ouvertes.filter((f) => f.borne === 1e400);
					const connues = ouvertes.filter((f) => f.borne < 1e400).sort((a, b) => b.borne - a.borne);
					const limite = connues[0]?.borne ?? -1e400;
					this.toutes.sort((a, b) => b.playlist.tri - a.playlist.tri);
					const utiles = connues.filter((f) => f.borne > (this.toutes[this.voulu - 1]?.playlist.tri ?? -1e400));
					const etabli = !this.cherche && !neuves.length && !utiles.length;
					const [cartes, n] = this.visibles(this.toutes, (c) => c.playlist.id, (c) => c.playlist.tri, limite, this.voulu, etabli, this.cartes.length);
					this.voulu = n;
					if (!memes(cartes, this.cartes)) this.cartes = cartes;
					if (this.aGarder(ECRAN_LISTES, cartes.length, etabli)) this.enregistrer(ECRAN_LISTES, cartes.map((c) => ({
						...c,
						playlist: ranger$1(c.playlist)
					})));
					for (let f; enVol.size < LECTURES$2 && (f = choisir(utiles, neuves, enVol));) {
						const file = f;
						enVol.set(file, file.borne === 1e400);
						this.avancer(file, tour).then(() => {
							enVol.delete(file);
							pas();
						});
					}
					if (enVol.size || this.cherche) return;
					this.fini = !ouvertes.length && cartes.length <= n;
					this.pas = void 0;
					this.occupe = false;
					fin();
				};
				pas();
			});
		}

		async lireVideos(f, tour) {
			let complet = true;
			const manque = (e) => {
				complet = false;
				if (tour === this.tour) this.rater(f.streamer.login, e, f.streamer.nom);
			};
			const vs = await dernieres(f.source, 15, manque).catch((e) => {
				manque(e);
				return [];
			});
			if (tour !== this.tour) return;
			this.attendVideos.delete(f);
			if (complet) this.lacher(f.streamer.login, () => true, () => false);
			for (const video of vs) if (!this.toutesVideos.some((c) => c.video.id === video.id)) {
				this.anciennes.delete(video.id);
				this.toutesVideos.push({
					streamer: f.streamer,
					source: f.source,
					video
				});
			}
		}
		async voirVideos(combien) {
			this.vouluVideos = Math.max(this.vouluVideos, combien);
			this.chercher();
			if (this.occupeVideos) return void this.pasVideos?.();
			this.occupeVideos = true;
			const { tour } = this;
			await this.souvenir();
			if (tour !== this.tour) return;
			await new Promise((fin) => {
				const enVol =   new Map();
				const pas = this.pasVideos = () => {
					if (tour !== this.tour) return fin();
					const attente = [...this.attendVideos];
					const neuves = attente.filter((f) => f.tete === void 0);
					const connues = attente.filter((f) => f.tete !== void 0).sort((a, b) => b.tete - a.tete);
					const limite = connues[0]?.tete ?? -1e400;
					this.toutesVideos.sort((a, b) => b.video.le - a.video.le);
					const utiles = connues.filter((f) => f.tete > (this.toutesVideos[this.vouluVideos - 1]?.video.le ?? -1e400));
					const etabli = !this.cherche && !neuves.length && !utiles.length;
					const [videos, n] = this.visibles(this.toutesVideos, (c) => c.video.id, (c) => c.video.le, limite, this.vouluVideos, etabli, this.videos.length);
					this.vouluVideos = n;
					if (!memes(videos, this.videos)) this.videos = videos;
					if (this.aGarder(ECRAN_VIDEOS, videos.length, etabli)) this.enregistrer(ECRAN_VIDEOS, videos);
					for (let f; enVol.size < LECTURES$2 && (f = choisir(utiles, neuves, enVol));) {
						const file = f;
						enVol.set(file, file.tete === void 0);
						this.lireVideos(file, tour).then(() => {
							enVol.delete(file);
							pas();
						});
					}
					if (enVol.size || this.cherche) return;
					this.finiVideos = !attente.length && videos.length <= n;
					this.pasVideos = void 0;
					this.occupeVideos = false;
					fin();
				};
				pas();
			});
		}
	};
	var accueil = new Accueil();

	var Chaine$1 = class Chaine$1 {
		login;
		#streamer =   state();
		get streamer() {
			return get(this.#streamer);
		}
		set streamer(value) {
			set(this.#streamer, value);
		}
		#enLive =   state(false);
		get enLive() {
			return get(this.#enLive);
		}
		set enLive(value) {
			set(this.#enLive, value, true);
		}
		#sources =   state([]);
		get sources() {
			return get(this.#sources);
		}
		set sources(value) {
			set(this.#sources, value);
		}
		#yt =   state();
		get yt() {
			return get(this.#yt);
		}
		set yt(value) {
			set(this.#yt, value);
		}
		#playlists =   state([]);
		get playlists() {
			return get(this.#playlists);
		}
		set playlists(value) {
			set(this.#playlists, value);
		}
		#etat =   state("charge");
		get etat() {
			return get(this.#etat);
		}
		set etat(value) {
			set(this.#etat, value, true);
		}
		#panne =   state();
		get panne() {
			return get(this.#panne);
		}
		set panne(value) {
			set(this.#panne, value, true);
		}
		#occupe =   state(false);
		get occupe() {
			return get(this.#occupe);
		}
		set occupe(value) {
			set(this.#occupe, value, true);
		}
		#reste =   state(0);
		get reste() {
			return get(this.#reste);
		}
		set reste(value) {
			set(this.#reste, value, true);
		}
		#toutes =   state();
		get toutes() {
			return get(this.#toutes);
		}
		set toutes(value) {
			set(this.#toutes, value);
		}
		#ratees =   state([]);
		get ratees() {
			return get(this.#ratees);
		}
		set ratees(value) {
			set(this.#ratees, value);
		}
		#arret =   state(false);
		get arret() {
			return get(this.#arret);
		}
		set arret(value) {
			set(this.#arret, value, true);
		}
		#annoncees =   state([]);
		get annoncees() {
			return get(this.#annoncees);
		}
		set annoncees(value) {
			set(this.#annoncees, value);
		}
		#relue =   state(0);
		get relue() {
			return get(this.#relue);
		}
		set relue(value) {
			set(this.#relue, value, true);
		}
		file = [];
		tour = 0;
		age;
		constructor(login) {
			this.login = login;
		}
		get source() {
			return this.sources[0];
		}

		async ouvrir(combien = 4) {
			enLive(this.login).then((oui) => this.enLive = oui, () => {});
			this.age = combien ? -1 : void 0;
			const debut = this.lire(combien), { tour } = this;
			if (!combien) return void await debut;
			const sue = await debut;
			if (tour !== this.tour) return;
			if (!sue) {
				this.age = void 0;
				await this.lire(combien);
				return;
			}
			const neuve = new Chaine$1(this.login);
			await neuve.lire(Math.max(combien, this.playlists.length));
			while (tour === this.tour && neuve.reste && !neuve.arret && neuve.playlists.length < this.playlists.length) await neuve.suite(this.playlists.length - neuve.playlists.length);
			if (tour !== this.tour || neuve.etat === "panne") return;
			this.tour++;
			this.age = void 0;
			Object.assign(this, {
				streamer: neuve.streamer,
				sources: neuve.sources,
				yt: neuve.yt,
				annoncees: neuve.annoncees,
				playlists: neuve.playlists,
				toutes: neuve.toutes,
				ratees: neuve.ratees,
				panne: neuve.panne,
				arret: neuve.arret,
				reste: neuve.reste,
				file: neuve.file,
				occupe: neuve.occupe,
				etat: neuve.etat
			});
			this.relue++;
		}

		async lire(combien) {
			const tour = ++this.tour;
			this.etat = "charge";
			this.playlists = this.ratees = [];
			this.toutes = void 0;
			this.arret = false;
			this.panne = void 0;
			this.occupe = false;
			try {
				const { streamer, sources } = await fiche$1(this.login);
				if (tour !== this.tour) return true;
				this.streamer = streamer;
				this.sources = sources;
				if (!streamer || !sources.length) {
					this.etat = streamer ? "sansSource" : "inconnu";
					return true;
				}
				const yt = await ouvrirSource(sources[0], this.age);
				if (tour !== this.tour) return true;
				this.yt = yt;
				this.annoncees = yt.playlists;
				this.file = [...yt.playlists];
				this.reste = this.file.length;
				this.etat = "pret";
				await this.suite(combien);
				return this.age !== -1 || this.playlists.length > 0 || !!this.toutes;
			} catch (e) {
				if (tour !== this.tour) return true;
				if (this.age === -1) return false;
				this.panne = kindOf(e);
				this.etat = "panne";
			}
			return true;
		}

		async suite(combien = 4) {
			if (this.occupe || this.toutes) return;
			this.occupe = true;
			const { tour } = this;
			const yt = this.yt;
			let vues = 0;
			while (this.file.length && vues < combien) {
				const lot = this.file.splice(0, combien - vues);
				const avant = this.playlists;
				const lues = lot.map(() => void 0);
				const ratees = [];
				await Promise.all(lot.map(async (p, i) => {
					try {
						const l = await lirePlaylist(p, yt, this.age);
						lues[i] = l ? await jusquAuBout(l, yt, this.age).catch(() => l) : null;
						if (!l && tour === this.tour) this.annoncees = this.annoncees.filter((x) => x.id !== p.id);
					} catch (e) {
						lues[i] = null;
						if (this.age !== -1 && kindOf(e) !== "missing") {
							ratees.push(p);
							if (tour === this.tour) this.panne = kindOf(e);
						}
					}
					if (tour !== this.tour) return;
					const trou = lues.indexOf(void 0);
					this.playlists = [...avant, ...lues.slice(0, trou < 0 ? void 0 : trou).filter((x) => !!x)];
				}));
				if (tour !== this.tour) return;
				vues += this.playlists.length - avant.length;
				this.ratees = [...this.ratees, ...ratees];
				this.reste = this.file.length;
				if (ratees.length && ratees.length === lot.length) {
					this.arret = true;
					break;
				}
			}
			if (!this.file.length && !this.playlists.length && !this.ratees.length && yt.id && !yt.partielle) {
				const p = await toutesLesVideos(yt.id, this.age).catch((e) => {
					if (this.age !== -1) this.panne = kindOf(e);
				});
				if (tour !== this.tour) return;
				this.toutes = p ?? void 0;
			}
			this.occupe = false;
		}

		async toutesDe(entiere) {
			const yt = this.yt;
			if (!yt.id || yt.partielle) return void 0;
			const p = this.toutes ?? await toutesLesVideos(yt.id);
			return p && (entiere ? completer(p, yt) : jusquAuBout(p, yt)).catch(() => p);
		}

		async reprendre() {
			this.file = [...this.ratees, ...this.file];
			this.ratees = [];
			this.arret = false;
			this.panne = void 0;
			this.reste = this.file.length;
			await this.suite();
		}

		async rangee(video) {
			const yt = this.yt;
			const le = yt.id ? (await fluxDe(yt.id).catch(() => [])).find((e) => e.id === video)?.publishedAt : void 0;
			if (le) return (await rangees$1(this.source, [{
				id: video,
				titre: "",
				le
			}], this.annoncees)).get(video);
			const lues = await Promise.all(this.annoncees.slice(0, 8).map((p) => lirePlaylist(p, yt).catch(() => void 0)));
			const dedans = (p) => !!p?.videos.some((v) => v.id === video);
			const vue = lues.find(dedans);
			if (vue) return vue;
			for (const p of lues) if (p?.suite && dedans(await completer(p, yt).catch(() => void 0))) return p;
		}

		async trouver(liste, video) {
			const yt = this.yt;
			const lire = async (p) => {
				const l = this.playlists.find((x) => x.id === p.id) ?? await lirePlaylist(p, yt, this.age).catch((e) => {
					if (this.age !== -1) throw e;
					return lirePlaylist(p, yt);
				});
				return l && (video ? completer(l, yt) : jusquAuBout(l, yt, this.age)).catch(() => l);
			};
			if (liste && estToutes(liste)) return this.toutesDe(!!video);
			if (liste) return lire(this.annoncees.find((p) => p.id === liste) ?? {
				id: liste,
				titre: ""
			});
			const ou = await this.rangee(video).catch(() => void 0);
			return ou ? lire(ou) : this.toutesDe(true);
		}
	};

	var PALIERS = [
		0,
		30,
		80,
		150,
		300
	];

	async function pourLaBarre(combien, avant, montrer, depuis = 1e400) {
		const chaines = suivies().slice(0, 600);
		const perdues =   new Set();
		const gens = await streamers(chaines, perdues);
		let manquees = perdues.size;
		const tetes = [];
		const ou = new Map(avant.flatMap((c) => c.playlist ? [[c.video.id, c.playlist]] : []));
		const ranger = async (cartes) => {
			const parSource =   new Map();
			for (const { source, video } of cartes) if (!ou.has(video.id)) parSource.set(source, [...parSource.get(source) ?? [], video]);
			await parcourir([...parSource], async ([s, videos]) => {
				for (const [id, p] of await rangees$1(s, videos).catch(() => [])) ou.set(id, p);
			});
			return cartes.map((c) => ({
				...c,
				playlist: ou.get(c.video.id)
			}));
		};
		const tirer = async (depuis = 1e400) => {
			const out = [];
			for (const t of tetes.toSorted((a, b) => b.t - a.t)) {
				if (out.length >= combien && out.sort((a, b) => b.video.le - a.video.le)[combien - 1].video.le >= t.t && t.t < depuis) break;
				for (const video of await dernieres(t.source, 5, () => manquees++).catch(() => (manquees++, []))) if (!out.some((c) => c.video.id === video.id)) out.push({
					streamer: t.streamer,
					source: t.source,
					video
				});
			}
			out.sort((a, b) => b.video.le - a.video.le);
			return [...await ranger(out.slice(0, combien)), ...out.slice(combien).filter((c) => c.video.le > depuis)];
		};
		const connues = new Set((await Promise.all([...gens.values()].map(async (x) => await dejaTrouvees(x.login) ? x : void 0))).filter((x) => x !== void 0));
		let faites = 0;
		await parcourir([...connues, ...[...gens.values()].filter((x) => !connues.has(x))], async (streamer) => {
			try {
				const source = (await sourcesDe(streamer))[0];
				const t = source ? await derniereHeure(source) : 0;
				if (t) tetes.push({
					streamer,
					source,
					t
				});
			} catch {
				manquees++;
			}
			if (gens.size > 60 && PALIERS.includes(++faites - connues.size)) tirer().then((c) => {
				if (faites < gens.size && c.length) montrer(c);
			});
		});
		return {
			cartes: await tirer(depuis),
			chaines,
			manquees
		};
	}

	var CLE_BARRE = "barre5";
	var barreGardee = async () => relire(CLE_BARRE, true);

	var EMPTY_LIFETIME = 864e5;
	var opening;
	var db = () => opening ??= openDB("tse-repere", 1, {
		upgrade(d) {
			d.createObjectStore("transcripts", { keyPath: ["videoId", "lang"] });
		},
		terminated() {
			opening = void 0;
		}
	});
	async function readTranscripts(ids, lang, now = Date.now()) {
		const store = (await db()).transaction("transcripts").store;
		const found = await Promise.all(ids.map((id) => store.get([id, lang])));
		return new Map(found.flatMap((t) => t && (t.texts.length || now - t.fetchedAt < EMPTY_LIFETIME) ? [[t.videoId, t]] : []));
	}
	async function saveTranscript(transcript) {
		await (await db()).put("transcripts", transcript);
	}

	async function dropTranscript(videoId, lang) {
		await (await db()).delete("transcripts", [videoId, lang]);
	}

	var cacheCount = async () => (await db()).count("transcripts");

	async function clearCache() {
		const tx = (await db()).transaction([...(await db()).objectStoreNames], "readwrite");
		for (const name of tx.objectStoreNames) tx.objectStore(name).clear();
		await tx.done;
	}

	var JOUR$5 = 864e5;
	var VISITES$1 = "tse:visits", ABONNEMENTS$1 = "tse:subs";
	var lire$5 = (cle) => {
		try {
			return Object.entries(JSON.parse(localStorage.getItem(cle) ?? "{}") ?? {});
		} catch {
			return [];
		}
	};

	var score = (visites, t = Date.now()) => (Array.isArray(visites) ? visites : []).map(Number).filter((v) => Number.isFinite(v) && v > 0).sort((a, b) => b - a).slice(0, 20).reduce((s, v) => s + 2 ** (-Math.max(0, t - v) / (7 * JOUR$5)), 0);
	var jour = (t) => new Date(t).setHours(0, 0, 0, 0);

	var abonne = (v) => {
		if (!Array.isArray(v) || !v[0] || !(Date.now() - Number(v[1]) < 120 * JOUR$5)) return false;
		const fin = Number(v[5]);
		return !(fin > 0 && (v[6] || v[4] === "gifts") && jour(fin) < jour(Date.now()));
	};

	function classees(tri = "visites") {
		const visites = new Map(lire$5(VISITES$1)), abonnements = new Map(lire$5(ABONNEMENTS$1).filter(([, v]) => abonne(v)));
		return [...  new Set([...visites.keys(), ...abonnements.keys()])].filter(suit).map((login) => ({
			login,
			score: score(visites.get(login)),
			abonne: abonnements.has(login),
			mois: Number(abonnements.get(login)?.[2]) || 0
		})).filter((x) => x.score > 0 || x.abonne).sort((a, b) => (tri === "abonnements" ? Number(b.abonne) - Number(a.abonne) : 0) || b.score - a.score || b.mois - a.mois || (a.login < b.login ? -1 : 1));
	}

	var LECTURES$1 = 8, AVANCE = 6;
	var Favoris$1 = class {
		#etageres =   state([]);
		get etageres() {
			return get(this.#etageres);
		}
		set etageres(value) {
			set(this.#etageres, value);
		}
		#connues =   state(0);
		get connues() {
			return get(this.#connues);
		}
		set connues(value) {
			set(this.#connues, value, true);
		}
		#occupe =   state(false);
		get occupe() {
			return get(this.#occupe);
		}
		set occupe(value) {
			set(this.#occupe, value, true);
		}
		#fini =   state(false);
		get fini() {
			return get(this.#fini);
		}
		set fini(value) {
			set(this.#fini, value, true);
		}
		#panne =   state();
		get panne() {
			return get(this.#panne);
		}
		set panne(value) {
			set(this.#panne, value, true);
		}
		#muettes =   state([]);
		get muettes() {
			return get(this.#muettes);
		}
		set muettes(value) {
			set(this.#muettes, value);
		}
		#tour =   state(0);
		get tour() {
			return get(this.#tour);
		}
		set tour(value) {
			set(this.#tour, value, true);
		}
		tri = "visites";
		voulu = 0;
		places =   new Map();
		vides =   new Set();
		enVol =   new Set();
		relues =   new Set();
		oublier() {
			this.tour++;
			this.voulu = this.connues = 0;
			this.places.clear();
			this.vides.clear();
			this.enVol.clear();
			this.relues.clear();
			this.etageres = this.muettes = [];
			this.occupe = this.fini = false;
			this.panne = void 0;
		}
		trier(tri) {
			this.tri = tri;
			this.avancer();
		}
		voir(combien) {
			this.voulu = Math.max(this.voulu, combien);
			this.avancer();
		}

		reprendre() {
			for (const { login } of this.muettes) this.relues.delete(login);
			this.muettes = [];
			this.panne = void 0;
			this.avancer();
		}

		avancer() {
			if (!this.voulu) return;
			const toutes = classees(this.tri);
			this.connues = toutes.length;
			const restent = toutes.filter(({ login }) => !this.vides.has(login) && (this.places.get(login)?.videos || !this.muettes.some((x) => x.login === login)));
			const abonnees = new Set(restent.filter((x) => x.abonne).map((x) => x.login));
			const proches = restent.slice(0, this.voulu + AVANCE).map((x) => x.login), ici = proches.slice(0, this.voulu);
			for (const l of proches) if (this.places.get(l)?.abonne !== abonnees.has(l)) this.places.set(l, {
				...this.places.get(l),
				login: l,
				abonne: abonnees.has(l)
			});
			for (const l of proches) if (this.enVol.size < LECTURES$1 && !this.relues.has(l) && !this.enVol.has(l)) this.remplir(l);
			const etageres = ici.map((l) => this.places.get(l));
			if (etageres.length !== this.etageres.length || etageres.some((x, i) => x !== this.etageres[i])) this.etageres = etageres;
			this.occupe = etageres.some((x) => !x.videos);
			this.fini = !this.occupe && restent.length <= this.voulu;
		}

		async remplir(login) {
			const { tour } = this;
			this.enVol.add(login);
			let nom = login, rate;
			const poser = (o) => {
				this.places.set(login, {
					...this.places.get(login),
					...o
				});
				this.avancer();
			};
			try {
				const streamer = await (await fiches([login])).get(login);
				if (tour !== this.tour) return;
				if (streamer) {
					nom = streamer.nom;
					poser({ streamer });
				}
				const source = streamer && (await sourcesDe(streamer))[0];
				const sues = source ? await dernieres(source, 15, void 0, -1).catch(() => []) : [];
				if (tour !== this.tour) return;
				if (sues.length) poser({
					source,
					videos: sues
				});
				const videos = source ? await dernieres(source, 15, (e) => {
					rate = e;
				}) : [];
				if (tour !== this.tour) return;
				if (videos.length) {
					poser({
						source,
						videos
					});
					rate = void 0;
				} else if (!rate) this.vides.add(login);
			} catch (e) {
				rate = e;
			}
			if (tour !== this.tour) return;
			this.enVol.delete(login);
			this.relues.add(login);
			if (rate && kindOf(rate) === "missing") this.vides.add(login);
			else if (rate) {
				this.panne = kindOf(rate);
				this.muettes = [...this.muettes, {
					login,
					nom
				}];
			}
			this.avancer();
		}
	};
	var favoris = new Favoris$1();

	var JOUR$4 = 864e5;
	var UNITES = [
		[/^sec/, JOUR$4 / 86400],
		[/^min/, JOUR$4 / 1440],
		[/^(heure|hour)/, JOUR$4 / 24],
		[/^(jour|day)/, JOUR$4],
		[/^(sem|week)/, 7 * JOUR$4]
	];

	function fourchette(age, lu) {
		const m = age.toLowerCase().match(/(\d+)\s+(sec|min|heure|hour|jour|day|sem|week|mois|month|an|year)/);
		if (!m) return void 0;
		const n = Number(m[1]), u = UNITES.find(([r]) => r.test(m[2]))?.[1];
		const [jeune, vieux] = u ? [n * u, (n + 1) * u] : /^mo/.test(m[2]) ? [30 * n * JOUR$4, 30.5 * (n + 1) * JOUR$4] : [365 * n * JOUR$4, 365.25 * (n + 1) * JOUR$4];
		const marge = u && u < 864e5 ? 0 : JOUR$4;
		return [lu - vieux - marge, lu - jeune + marge];
	}
	var borner = (x, [de, a]) => Math.min(a, Math.max(de, x));

	function situer(l, exactes =   new Map()) {
		const reperes = [];
		l.forEach((v, i) => {
			const sure = v.le ?? exactes.get(v.id), avant = l[i - 1]?.entre;
			if (avant && avant[0] !== v.entre[0] && avant[0] > v.entre[0]) reperes.push([i - .5, (Math.max(avant[0], v.entre[0]) + Math.min(avant[1], v.entre[1])) / 2]);
			if (sure !== void 0) reperes.push([i, sure]);
		});
		const premier = l[0], dernier = l.at(-1);
		if (!premier || !dernier) return [];
		if (!reperes.length || reperes[0][0] > 0) reperes.unshift([-.5, premier.entre[1]]);
		const [pa, ta] = reperes[0], [pz, tz] = reperes.at(-1), reste = l.length - .5 - pz;
		if (reste > 0) reperes.push([l.length - .5, Math.max(dernier.entre[0], pz > pa ? tz - (ta - tz) / (pz - pa) * reste : dernier.entre[0])]);
		let k = 0;
		return l.map((v, i) => {
			const sure = v.le ?? exactes.get(v.id);
			if (sure !== void 0) return sure;
			while (k < reperes.length - 2 && reperes[k + 1][0] <= i) k++;
			const [p, t] = reperes[k], [q, u] = reperes[k + 1] ?? reperes[k];
			return borner(q > p ? t + (u - t) * (i - p) / (q - p) : t, v.entre);
		});
	}

	async function autourDe(l, cible, dater) {
		const tard = cible + 3 * JOUR$4, tot = cible - 3 * JOUR$4;
		const exactes =   new Map(), muettes =   new Set(), out = [];
		let lo = -1, hi = l.length;
		while (lo + 1 < hi && l[lo + 1].entre[0] > tard) lo++;
		while (hi - 1 > lo && l[hi - 1].entre[1] < tot) hi--;
		for (let n = 0; n < 8; n++) {
			const vers = situer(l, exactes);
			let i = -1;
			for (let j = lo + 1; j < hi; j++) if (!muettes.has(j) && !exactes.has(l[j].id) && (i < 0 || Math.abs(vers[j] - cible) < Math.abs(vers[i] - cible))) i = j;
			if (i < 0) break;
			const jour = await dater(l[i].id);
			if (jour === void 0) {
				muettes.add(i);
				continue;
			}
			exactes.set(l[i].id, jour);
			if (jour > tard) lo = i;
			else if (jour < tot) hi = i;
			else out.push({
				video: l[i],
				jour
			});
		}
		return out;
	}

	var ilYaNAns = (n, t = Date.now()) => {
		const d = new Date(t);
		return new Date(d.getFullYear() - n, d.getMonth(), d.getDate()).getTime();
	};

	function tirees(rayon) {
		const vues =   new Map();
		for (const s of rayon.suites) for (const video of s.videos) if (!vues.has(video.id)) vues.set(video.id, {
			rayon,
			video,
			liste: s.liste
		});
		return [...vues.values()];
	}
	var parDate = (a, b) => b.video.vers - a.video.vers;

	var VIE = 60 * JOUR$4;

	var LISTES = 6, MAX = 1e3, PAGES = 2;

	var LECTURES = 6, RAPPELS = 24;

	var PROFONDES = 3;
	var MARGE$2 = 30 * JOUR$4;
	var lignesDe = (l, lu) => finies(l).flatMap((v) => {
		const f = v.age ? fourchette(v.age, lu) : void 0;
		return f && (v.duration ?? 0) > 180 ? [[
			v.id,
			v.title,
			v.duration,
			...f
		]] : [];
	});

	function raccorder(avant, tete, suite, t = Date.now()) {
		if (!avant || t - avant.ne > VIE || !suite) return {
			ne: t,
			lignes: tete,
			suite
		};
		const connues = new Map(avant.lignes.map((l) => [l[0], l])), ici = new Set(tete.map((l) => l[0]));
		const commune = avant.lignes.findLastIndex((l) => ici.has(l[0]));
		if (commune < 0) return {
			ne: t,
			lignes: tete,
			suite
		};
		const serrer = (l) => {
			const o = connues.get(l[0]);
			const de = Math.max(l[3], o?.[3] ?? 0), a = Math.min(l[4], o?.[4] ?? 1e400);
			return de < a ? [
				l[0],
				l[1],
				l[2],
				de,
				a
			] : l;
		};
		return {
			ne: avant.ne,
			lignes: [...tete.map(serrer), ...avant.lignes.slice(commune + 1).filter((l) => !ici.has(l[0]))],
			suite: avant.suite
		};
	}
	var CLE$8 = "fonds:";

	async function lireListe$1(id, liste, age) {
		const tete = await listeDe(id, age), monte = versLaFin(tete.videos), g = await relire(CLE$8 + id), lu = await relire(`liste:${id}`);
		let v = g?.v;
		if (!v || !lu || g.le < lu.le) {
			const lignes = lignesDe(tete.videos, lu?.le ?? Date.now());
			v = raccorder(monte ? void 0 : g?.v, lignes, tete.continuation);
			await garder(CLE$8 + id, v);
		}
		let s = enSuite(id, liste, v);
		for (let n = 0; monte && s.reste && n < MAX / 100; n++) s = await avancerListe(s);
		return s;
	}
	function enSuite(id, liste, g) {
		const l = g.lignes.map(([id, titre, duree, de, a]) => ({
			id,
			titre,
			duree,
			entre: [de, a]
		}));
		const milieu = (v) => v ? v.entre[0] + v.entre[1] : 0;
		const videos = milieu(l[0]) < milieu(l.at(-1)) ? l.toReversed() : l;
		const vers = situer(videos);
		return {
			id,
			liste,
			videos: videos.map((v, i) => ({
				...v,
				vers: vers[i]
			})),
			reste: !!g.suite && l.length < MAX
		};
	}

	async function avancerListe(s) {
		const g = (await relire(CLE$8 + s.id))?.v;
		if (!g?.suite) return {
			...s,
			reste: false
		};
		const lignes = [...g.lignes], connues = new Set(lignes.map((l) => l[0]));
		let { suite } = g;
		for (let n = 0; suite && n < PAGES; n++) {
			const p = await youtube("list", {
				target: { continuation: suite },
				lang: uiLang
			});
			lignes.push(...lignesDe(p.videos, Date.now()).filter((l) => !connues.has(l[0]) && connues.add(l[0])));
			suite = p.continuation;
		}
		const v = {
			...g,
			lignes,
			suite
		};
		await garder(CLE$8 + s.id, v);
		return enSuite(s.id, s.liste, v);
	}

	async function rayonDe(streamer, source, age) {
		const { login } = streamer;
		if (source.genre === "chaine" && !source.partielle) return {
			login,
			streamer,
			source,
			chaine: source.titre || streamer.nom,
			suites: [await lireListe$1(await listeEntiere(source.id, age), void 0, age)]
		};
		const yt = await ouvrirSource(source, age);
		return {
			login,
			streamer,
			source,
			chaine: yt.titre || streamer.nom,
			suites: await Promise.all(yt.playlists.slice(0, LISTES).map((p) => lireListe$1(p.id, p.id, age)))
		};
	}

	var pareils = (a, b) => !!a && a.chaine === b.chaine && a.suites.length === b.suites.length && a.suites.every((s, i) => {
		const o = b.suites[i];
		return s.id === o.id && s.reste === o.reste && s.videos.length === o.videos.length && s.videos.every((v, j) => v.id === o.videos[j].id && v.titre === o.videos[j].titre);
	});

	var assez = (s, cible) => !s.reste || cible !== void 0 && (s.videos.at(-1)?.vers ?? 0) < cible - MARGE$2;

	async function rayonJusqua(streamer, cible, signal) {
		const source = (await sourcesDe(streamer))[0];
		if (!source) return void 0;
		const r = await rayonDe(streamer, source);
		return {
			...r,
			suites: await Promise.all(r.suites.map(async (suite) => {
				for (let n = 0; n < MAX / 100 && !assez(suite, cible); n++) {
					signal.throwIfAborted();
					suite = await avancerListe(suite);
				}
				return suite;
			}))
		};
	}

	var JOURS = "jours";
	var jours;
	async function jourExact(id, lire) {
		const connus = await (jours ??= relire(JOURS).then((g) => g?.v ?? {}));
		if (connus[id] !== void 0) return connus[id];
		const jour = lire((await youtube("jour", {
			video: id,
			lang: uiLang
		}).catch((e) => {
			if (kindOf(e) === "missing") return { texte: "" };
			throw e;
		})).texte);
		if (jour !== void 0) {
			connus[id] = jour;
			await garder(JOURS, connus);
		}
		return jour;
	}
	var Fonds = class {
		#rayons =   state([]);
		get rayons() {
			return get(this.#rayons);
		}
		set rayons(value) {
			set(this.#rayons, value);
		}
		#occupe =   state(false);
		get occupe() {
			return get(this.#occupe);
		}
		set occupe(value) {
			set(this.#occupe, value, true);
		}
		#fini =   state(false);
		get fini() {
			return get(this.#fini);
		}
		set fini(value) {
			set(this.#fini, value, true);
		}
		#panne =   state();
		get panne() {
			return get(this.#panne);
		}
		set panne(value) {
			set(this.#panne, value, true);
		}
		#muettes =   state([]);
		get muettes() {
			return get(this.#muettes);
		}
		set muettes(value) {
			set(this.#muettes, value);
		}
		#tour =   state(0);
		get tour() {
			return get(this.#tour);
		}
		set tour(value) {
			set(this.#tour, value, true);
		}
		ordre = [];
		faits =   new Map();
		sues =   new Set();
		relues =   new Set();
		enVol =   new Set();
		oublier() {
			this.tour++;
			this.faits.clear();
			this.sues.clear();
			this.relues.clear();
			this.enVol.clear();
			this.rayons = this.muettes = [];
			this.ordre = [];
			this.occupe = this.fini = false;
			this.panne = void 0;
			jours = void 0;
		}

		async voir() {
			const { tour } = this;
			const toutes = [...  new Set([...classees().map((x) => x.login), ...suivies()])].filter((l) => !this.ordre.includes(l));
			const utiles = await Promise.all(toutes.map(async (l) => await sourcesConnues(l) === false ? [] : [l]));
			if (tour !== this.tour) return;
			this.ordre.push(...utiles.flat().filter((l) => !this.ordre.includes(l)));
			this.avancer();
		}
		reprendre() {
			for (const { login } of this.muettes) {
				this.relues.delete(login);
				if (!this.faits.get(login)) this.faits.delete(login);
			}
			this.muettes = [];
			this.panne = void 0;
			this.avancer();
		}
		avancer() {
			const ici = this.ordre.filter(suit).slice(0, 600);
			const rappel = ici.some((l) => !this.sues.has(l)), places = rappel ? RAPPELS : LECTURES, faites = rappel ? this.sues : this.relues;
			for (const l of ici) if (this.enVol.size < places && !faites.has(l) && !this.enVol.has(l)) this.lire(l, rappel);
			if (rappel && this.enVol.size) {
				this.occupe = true;
				return;
			}
			const rayons = ici.flatMap((l) => this.faits.get(l) ?? []);
			if (rayons.length !== this.rayons.length || rayons.some((r, i) => r !== this.rayons[i])) this.rayons = rayons;
			this.occupe = ici.some((l) => !this.faits.has(l));
			this.fini = !this.occupe && !!ici.length;
		}

		async lire(login, rappel) {
			const { tour } = this;
			this.enVol.add(login);
			let nom = login, rayon, rate;
			try {
				const sue = rappel ? await sourceSue(login) : void 0;
				if (sue || !rappel) {
					const streamer = await (await fiches([login])).get(login);
					nom = streamer?.nom ?? login;
					const source = streamer && (sue ?? (await sourcesDe(streamer))[0]);
					if (source) rayon = await rayonDe(streamer, source, rappel ? -1 : void 0);
				}
			} catch (e) {
				rate = e;
			}
			if (tour !== this.tour) return;
			this.enVol.delete(login);
			(rappel ? this.sues : this.relues).add(login);
			const avant = this.faits.get(login), garni = rayon?.suites.some((s) => s.videos.length);
			if (rappel) {
				if (garni) this.faits.set(login, rayon);
			} else if (rate && kindOf(rate) !== "missing") {
				this.panne = kindOf(rate);
				this.muettes = [...this.muettes, {
					login,
					nom
				}];
				this.faits.set(login, avant);
			} else if (!garni) this.faits.set(login, void 0);
			else if (!pareils(avant, rayon)) this.faits.set(login, rayon);
			this.avancer();
		}

		async creuser(login, cible) {
			const { tour } = this;
			for (let n = 0; n < MAX / 100; n++) {
				const r = this.faits.get(login);
				if (!r || r.suites.every((s) => assez(s, cible))) return r;
				const suites = await Promise.all(r.suites.map((s) => assez(s, cible) ? s : avancerListe(s)));
				if (tour !== this.tour) return void 0;
				this.faits.set(login, {
					...r,
					suites
				});
				this.avancer();
				if (cible === void 0) break;
			}
			return this.faits.get(login);
		}
		#plusLoin =   user_derived(() => this.rayons.some((r) => r.suites.some((s) => s.reste)));
		get plusLoin() {
			return get(this.#plusLoin);
		}
		set plusLoin(value) {
			set(this.#plusLoin, value);
		}
		async approfondir() {
			if (this.creuse) return;
			this.creuse = true;
			const file = this.rayons.filter((r) => r.suites.some((s) => s.reste)).map((r) => r.login);
			const suivant = async () => {
				for (let l = file.shift(); l; l = file.shift()) await this.creuser(l).catch((e) => {
					this.panne = kindOf(e);
					if (this.panne === "blocked") file.length = 0;
				});
			};
			await Promise.all(Array.from({ length: PROFONDES }, suivant));
			this.creuse = false;
		}
		#creuse =   state(false);
		get creuse() {
			return get(this.#creuse);
		}
		set creuse(value) {
			set(this.#creuse, value, true);
		}
	};
	var fonds = new Fonds();

	var plat = (x) => words(normalize(x)).join(" ");

	var AVEC = /(?<![\p{L}\p{N}])(?:ft\.?|feat\.?|featuring|avec|with|w\/|con|mit|com|z)(?=[\s@])\s*([^)\]|•–—]*?)(?=\s[-–—]\s|[)\]|•–—]|\/\/|$)/giu;
	var COUPES = /\s[-–—]\s|[•|()[\]]|\/\/|\s?:\s|[!?]+(?:\s|$)|\s\/\s/;
	var NUMERO = /(?:^|\s)(?:partie|part|pt|[ée]pisode|[ée]p|jour|day|tag|folge|saison|season|acte|act|chapitre|chapter|d[ée]?but|fin)\.?\s*[\divx]+(?:\s.*)?$/iu;

	var decoupes =   new Map();
	function morceaux(titre) {
		const deja = decoupes.get(titre);
		if (deja) return deja;
		const out =   new Map();
		for (const brut of [...titre.replace(AVEC, " ").split(COUPES), ...titre.split(COUPES)]) {
			const x = brut.replace(NUMERO, "").replace(/#\s?\d+.*$/, "").replace(/#(?=\p{L})/gu, "").replace(/[^\p{L}\p{N}\s:'’.&+-]/gu, " ").replace(/\s+/g, " ").replace(/^[\s:.'’&+-]+|[\s:'’&+-]+$/g, "");
			const cle = plat(x);
			if (cle.length > 2 && x.length <= 45 && cle.split(" ").length <= 7 && !/^\d+$/.test(cle) && !out.has(cle)) out.set(cle, x);
		}
		const l = [...out.values()];
		decoupes.set(titre, l);
		return l;
	}

	var colle = (x) => plat(x).replaceAll(" ", "");
	function annuaire(chaines) {
		const noms =   new Map(), surs =   new Set(), double =   new Set();
		const poser = (ecrit, login, sur) => {
			const c = colle(ecrit);
			if (c.length < 3) return;
			if (noms.has(c) && noms.get(c) !== login) double.add(c);
			noms.set(c, login);
			if (sur) surs.add(c);
		};
		for (const { login, nom } of chaines) {
			const sur = (x) => x.length > 5 && /[\d_]|\p{Ll}\p{Lu}/u.test(x);
			poser(nom, login, sur(nom));
			poser(login, login, sur(nom) || sur(login));
			const court = login.replace(/[\d_]+$/, "");
			if (court !== login && court.length > 4) poser(court, login, false);
		}
		for (const c of double) {
			noms.delete(c);
			surs.delete(c);
		}
		return {
			noms,
			surs
		};
	}

	function invites(titre, moi, a) {
		const out =   new Set();
		const voir = (c, sur = false) => {
			const l = a.noms.get(c);
			if (l && l !== moi && (!sur || a.surs.has(c))) out.add(l);
			return !!l;
		};
		for (const [, nom] of titre.matchAll(/@([\p{L}\p{N}_.-]{3,30})/gu)) voir(colle(nom));
		for (const [, qui] of titre.matchAll(AVEC)) for (const groupe of qui.split(/[,+&/]|\s(?:et|and|und|y|e|i|x)\s/iu)) {
			const m = words(normalize(groupe));
			for (let i = 0; i < Math.min(m.length, 6); i++) for (const n of [
				4,
				3,
				2,
				1
			]) if (i + n <= m.length && voir(m.slice(i, i + n).join(""))) {
				i += n - 1;
				break;
			}
		}
		for (const m of titre.match(/[\p{L}\p{N}_]+/gu) ?? []) voir(colle(m), true);
		return [...out];
	}

	var ENSEMBLE$1 = 2, PROCHES = 16;
	var CeJour = class {
		#annees =   state([]);
		get annees() {
			return get(this.#annees);
		}
		set annees(value) {
			set(this.#annees, value);
		}
		jusqua = 0;
		chaines = PROCHES;
		faits =   new Set();
		ratees =   new Set();
		enVol =   new Map();
		tour = 0;
		oublier() {
			this.tour++;
			this.jusqua = 0;
			this.chaines = PROCHES;
			this.faits.clear();
			this.ratees.clear();
			this.enVol.clear();
			this.annees = [];
		}

		voir(n) {
			this.jusqua = Math.min(10, Math.max(this.jusqua, n));
			this.avancer();
		}

		elargir() {
			if (this.annees.some((a) => a.cherche) || fonds.rayons.length <= this.chaines) return;
			this.chaines += PROCHES;
			this.avancer();
		}
		reprendre() {
			this.ratees.clear();
			this.avancer();
		}
		avancer() {
			const annees = Array.from({ length: this.jusqua }, (_, i) => i + 1);
			const reste = annees.flatMap((n) => fonds.rayons.slice(0, this.chaines).map((r) => [
				n,
				r.login,
				`${n} ${r.login}`
			])).filter(([, , cle]) => !this.faits.has(cle) && !this.ratees.has(cle));
			for (const [n, login, cle] of reste) if (this.enVol.size < ENSEMBLE$1 && !this.enVol.has(cle) && ![...this.enVol.keys()].some((k) => k.endsWith(` ${login}`))) this.chercher(n, login, cle);
			this.annees = annees.map((n) => this.annees[n - 1] ?? {
				n,
				cible: ilYaNAns(n),
				souvenirs: [],
				cherche: true
			}).map((a) => {
				const cherche = fonds.occupe && fonds.rayons.length < this.chaines || reste.some(([n]) => n === a.n);
				return a.cherche === cherche ? a : {
					...a,
					cherche
				};
			});
		}
		async chercher(n, login, cle) {
			const { tour } = this, cible = ilYaNAns(n);
			this.enVol.set(cle, n);
			try {
				const r = await fonds.creuser(login, cible - 3 * JOUR$4);
				const trouvees = [];
				for (const s of r?.suites ?? []) for (const { video, jour } of await autourDe(s.videos, cible, (id) => jourExact(id, jourDe))) if (!trouvees.some((x) => x.video.id === video.id)) trouvees.push({
					rayon: r,
					video: {
						...video,
						vers: jour
					},
					liste: s.liste,
					jour
				});
				if (tour !== this.tour) return;
				this.faits.add(cle);
				if (trouvees.length) this.annees = this.annees.map((a) => a.n === n ? {
					...a,
					souvenirs: [...a.souvenirs, ...trouvees].sort((x, y) => Math.abs(x.jour - cible) - Math.abs(y.jour - cible))
				} : a);
			} catch (e) {
				if (tour !== this.tour) return;
				this.ratees.add(cle);
				fonds.panne = kindOf(e);
			}
			this.enVol.delete(cle);
			this.avancer();
		}
	};
	var ceJour = new CeJour();

	var deChaine$1 =   new WeakMap();

	function duos(rayons, noms) {
		const a = annuaire(noms), cle = noms.map((x) => `${x.login} ${x.nom}`).join("\n");
		return rayons.flatMap((r) => {
			let g = deChaine$1.get(r);
			if (g?.noms !== cle) deChaine$1.set(r, g = {
				noms: cle,
				duos: tirees(r).flatMap((t) => {
					const avec = invites(t.video.titre, r.login, a);
					return avec.length ? [{
						...t,
						avec
					}] : [];
				})
			});
			return g.duos;
		}).sort(parDate);
	}

	var JOUR$3 = 864e5, MOIS = 30;
	var aujourdhui = () => Math.floor(Date.now() / JOUR$3),

	PAR_DEMANDE = 15;

	var SUIVI = 2e4, CELEBRE = 1e6;

	var PAS_DES_JEUX =   new Set([
		"499973",
		"66082",
		"27284",
		"515467",
		"499634",
		"29452",
		"1717826546",
		"498592"
	]);

	var jeuDe = (g) => !g?.id || PAS_DES_JEUX.has(g.id) || g.tags?.some((t) => /^(irl|creative)$/i.test(t.tagName)) ? 0 : {
		id: g.id,
		nom: g.displayName || g.name,
		suivi: g.followersCount ?? 0,
		image: /^https:\/\/static-cdn\.jtvnw\.net\/ttv-boxart\//.test(g.boxArtURL ?? "") ? g.boxArtURL : ""
	};
	var CLE$7 = "jeux";
	var connus;
	var table = async () => connus ??= (await relire(CLE$7))?.v ?? {};

	var oublierJeux = () => {
		connus = void 0;
	};

	var ENSEMBLE = 4;

	async function apprendre(noms) {
		const t = await table(), jour = aujourdhui();
		const manque = [...noms].filter(([cle]) => !t[cle] || jour - t[cle][0] > MOIS);
		const envois = [];
		for (let i = 0; i < manque.length; i += 150) envois.push(manque.slice(i, i + 150));
		const suite = envois[Symbol.iterator]();
		await Promise.all(Array.from({ length: ENSEMBLE }, async () => {
			for (const envoi of suite) {
				const lots = [];
				for (let i = 0; i < envoi.length; i += PAR_DEMANDE) lots.push(envoi.slice(i, i + PAR_DEMANDE));
				const lus = await gql(lots.map((lot) => ({
					query: `query TseArchivesJeux(${lot.map((_, j) => `$a${j}:String!`).join()}){${lot.map((_, j) => `a${j}:game(name:$a${j}){id name displayName followersCount boxArtURL(width:144,height:192) tags(tagType:CONTENT){tagName}}`).join(" ")}}`,
					variables: Object.fromEntries(lot.map(([, nom], j) => [`a${j}`, nom]))
				})));
				for (const [i, lot] of lots.entries()) for (const [j, [cle]] of lot.entries()) {
					const d = lus[i];
					if (d && `a${j}` in d) t[cle] = [jour, jeuDe(d[`a${j}`])];
				}
			}
		}));
		if (manque.length) await garder(CLE$7, t);
		return manque.length > 0;
	}
	var JOUES = "joues";
	async function jouesSurTwitch(logins) {
		const t = (await relire(JOUES))?.v ?? {}, jour = aujourdhui(), manque = logins.filter((l) => t[l]?.[0] !== jour);
		const suite = Array.from({ length: Math.ceil(manque.length / 10) }, (_, i) => manque.slice(i * 10, i * 10 + 10))[Symbol.iterator]();
		await Promise.all(Array.from({ length: ENSEMBLE }, async () => {
			for (const l of suite) {
				const [d] = await gql([{
					query: "query TseArchivesJoues($l:[String!]){users(logins:$l){login videos(first:30,type:ARCHIVE,sort:TIME){edges{node{game{id}}}}}}",
					variables: { l }
				}]);
				for (const u of d?.users ?? []) if (u) t[u.login] = [jour, [...  new Set([...t[u.login]?.[1] ?? [], ...(u.videos?.edges ?? []).flatMap((e) => e.node?.game?.id ?? [])])]];
			}
		}));
		if (manque.length) await garder(JOUES, t);
		return t;
	}

	function aDemander(titres) {
		const vus =   new Map(), ecrits =   new Map();
		for (const titre of titres) for (const m of morceaux(titre)) {
			const cle = plat(m);
			vus.set(cle, (vus.get(cle) ?? 0) + 1);
			if (!ecrits.has(cle)) ecrits.set(cle, m);
		}
		return new Map([...ecrits].filter(([cle]) => vus.get(cle) > 1));
	}

	var Ludotheque = class Ludotheque {
		parNom =   new Map();

		partout = [];
		constructor(connus) {
			for (const [cle, [, jeu]] of Object.entries(connus)) if (jeu) this.parNom.set(cle, jeu);
			for (const [cle, jeu] of this.parNom) if (cle === plat(jeu.nom) && (cle.includes(" ") ? cle.length > 7 : cle.length > 5 && jeu.suivi >= CELEBRE)) this.partout.push([` ${cle} `, jeu]);
			this.partout.sort((a, b) => b[0].length - a[0].length);
		}

		static douteux = (cle, jeu) => jeu.suivi < SUIVI && (!cle.includes(" ") || !plat(jeu.nom).startsWith(cle));

		nomme = (id) => [...this.parNom.values()].find((j) => j.id === id);

		de(titre, joues = []) {
			const trouves = morceaux(titre).flatMap((m) => {
				const cle = plat(m), jeu = this.parNom.get(cle);
				return jeu && (!Ludotheque.douteux(cle, jeu) || joues.includes(jeu.id)) ? [jeu] : [];
			});
			if (trouves.length) return trouves.reduce((a, b) => b.suivi > a.suivi ? b : a);
			const t = ` ${plat(titre)} `;
			return this.partout.find(([nom]) => t.includes(nom))?.[1];
		}
	};
	var ludotheque = async () => new Ludotheque(await table());

	var deChaine =   new WeakMap();
	function jeuxDe(r, ludo, joues) {
		let g = deChaine.get(r);
		if (g?.ludo !== ludo || g.joues !== joues) deChaine.set(r, g = {
			ludo,
			joues,
			jeux: tirees(r).flatMap((t) => {
				const jeu = ludo.de(t.video.titre, joues);
				return jeu ? [[jeu, t]] : [];
			})
		});
		return g.jeux;
	}

	function rangees(rayons, ludo, joues) {
		const par =   new Map();
		for (const r of rayons) for (const [jeu, t] of jeuxDe(r, ludo, joues[r.login]?.[1])) {
			const rangee = par.get(jeu.id) ?? {
				jeu,
				cartes: [],
				chaines: 0
			};
			rangee.cartes.push(t);
			par.set(jeu.id, rangee);
		}
		for (const x of par.values()) {
			x.cartes.sort(parDate);
			x.chaines = new Set(x.cartes.map((c) => c.rayon.login)).size;
		}
		return [...par.values()].sort((a, b) => parDate(a.cartes[0], b.cartes[0]));
	}

	var ParJeu$1 = class {
		#ludo =   state();
		get ludo() {
			return get(this.#ludo);
		}
		set ludo(value) {
			set(this.#ludo, value);
		}
		#joues =   state({});
		get joues() {
			return get(this.#joues);
		}
		set joues(value) {
			set(this.#joues, value);
		}
		#occupe =   state(false);
		get occupe() {
			return get(this.#occupe);
		}
		set occupe(value) {
			set(this.#occupe, value, true);
		}
		#panne =   state(false);
		get panne() {
			return get(this.#panne);
		}
		set panne(value) {
			set(this.#panne, value, true);
		}
		attend;
		oublier() {
			oublierJeux();
			this.ludo = void 0;
			this.joues = {};
			this.panne = false;
		}

		async charger() {
			if (this.ludo) return;
			const [ludo, joues] = [await ludotheque(), (await relire("joues"))?.v ?? {}];
			this.ludo ??= ludo;
			this.joues = joues;
		}

		async reconnaitre(rayons) {
			this.attend = rayons;
			if (this.occupe) return;
			this.occupe = true;
			try {
				await this.charger();
				while (this.attend) {
					const l = this.attend;
					this.attend = void 0;
					const [appris, joues] = await Promise.all([apprendre(aDemander(l.flatMap((r) => tirees(r).map((t) => t.video.titre)))), jouesSurTwitch(l.map((r) => r.login))]);
					this.joues = { ...joues };
					if (appris) this.ludo = await ludotheque();
					this.panne = false;
				}
			} catch {
				this.panne = true;
			} finally {
				this.occupe = false;
			}
		}
		rangees = (rayons) => this.ludo ? rangees(rayons, this.ludo, this.joues) : [];

		de = (titre, login) => titre ? this.ludo?.de(titre, login ? this.joues[login]?.[1] : void 0) : void 0;
		nomme = (id) => this.ludo?.nomme(id);
	};
	var parJeu = new ParJeu$1();

	var ONGLETS = [
		"favoris",
		"videos",
		"playlists",
		"jeux",
		"decouvrir",
		"liste"
	];
	var RE = {
		login: /^[a-z0-9_]{1,25}$/,
		liste: /^[A-Z]{2}[\w-]{8,60}$/,
		video: /^[\w-]{11}$/
	};
	function lireRoute(href) {
		const u = new URL(href);
		if (u.pathname.replace(/\/$/, "") !== "/directory" || u.searchParams.get("tse") !== "archives") return void 0;
		const p = (k, re) => {
			const v = u.searchParams.get(k);
			return v && re.test(v) ? v : void 0;
		};
		const login = p("chaine", RE.login), liste = p("liste", RE.liste), video = p("video", RE.video), t = p("t", /^\d{1,6}$/);
		if (video) return {
			vue: "lecture",
			login,
			liste,
			video,
			t: t ? Number(t) : void 0,
			file: u.searchParams.get("suite") === "liste" || void 0
		};
		if (login) return {
			vue: "chaine",
			login,
			liste
		};
		const onglet = ONGLETS.find((o) => o === u.searchParams.get("onglet")) ?? "favoris", jeu = onglet === "jeux" ? p("jeu", /^\d{1,12}$/) : void 0;
		return {
			vue: "archives",
			onglet,
			...jeu && { jeu }
		};
	}
	function adresse(r) {
		const q = new URLSearchParams({ tse: "archives" });
		if (r.vue === "archives" && r.onglet !== "favoris") q.set("onglet", r.onglet);
		if (r.vue === "archives" && r.jeu) q.set("jeu", r.jeu);
		if (r.vue !== "archives") {
			if (r.login) q.set("chaine", r.login);
			if (r.liste) q.set("liste", r.liste);
		}
		if (r.vue === "lecture") {
			q.set("video", r.video);
			if (r.t !== void 0) q.set("t", String(r.t));
			if (r.file) q.set("suite", "liste");
		}
		return `/directory?${q}`;
	}
	var Chemin = class {
		#route =   state(lireRoute(location.href));
		get route() {
			return get(this.#route);
		}
		set route(value) {
			set(this.#route, value);
		}
		vu = location.href;
		hauteurs =   new Map();
		relire = () => {
			if (location.href === this.vu) return;
			this.vu = location.href;
			this.route = lireRoute(location.href);
		};
		aller(r, remplacer = false) {
			const url = adresse(r);
			if (!this.route) return void location.assign(url);
			history[remplacer ? "replaceState" : "pushState"]({ tse: "archives" }, "", url);
			this.vu = location.href;
			this.route = r;
		}

		clic = (r) => (e) => {
			if (e.defaultPrevented || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
			e.preventDefault();
			this.aller(r);
		};
		suivre() {
			addEventListener("popstate", this.relire);
			globalThis.navigation?.addEventListener("currententrychange", () => queueMicrotask(this.relire));
			setInterval(this.relire, 400);
		}
	};
	var chemin = new Chemin();

	function ficheDe(s, chaine, v, liste) {
		const age = v.le || !v.age ? void 0 : parseAge(v.age);
		return {
			id: v.id,
			titre: v.titre,
			duree: v.duree,
			le: v.le ?? v.vers ?? (age && Math.round(Date.now() - (age.from + age.to) / 2)),
			login: s.login,
			nom: s.nom,
			avatar: s.avatar,
			chaine,
			liste
		};
	}
	var streamerDe = (f) => ({
		login: f.login,
		nom: f.nom,
		avatar: f.avatar,
		partenaire: false,
		liens: []
	});
	var texte = (x) => typeof x === "string";
	var nombre$2 = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;

	function fiche(x) {
		const f = x;
		if (!f || !texte(f.id) || !/^[\w-]{11}$/.test(f.id) || !texte(f.titre) || !texte(f.login) || !/^[a-z0-9_]{1,25}$/.test(f.login)) return void 0;
		return {
			id: f.id,
			titre: f.titre,
			login: f.login,
			nom: texte(f.nom) ? f.nom : f.login,
			avatar: texte(f.avatar) && /^https:\/\/static-cdn\.jtvnw\.net\//.test(f.avatar) ? f.avatar : "",
			chaine: texte(f.chaine) ? f.chaine : "",
			duree: nombre$2(f.duree) ? f.duree : void 0,
			le: nombre$2(f.le) ? f.le : void 0,
			liste: texte(f.liste) && /^[A-Z]{2}[\w-]{8,60}$/.test(f.liste) ? f.liste : void 0
		};
	}

	var ouvertes =   new Map();
	var ouvrirFiche = (f) => void ouvertes.set(f.id, f);
	var ficheOuverte = (id) => ouvertes.get(id);

	var lire$4 = (cle) => {
		try {
			return JSON.parse(localStorage.getItem(cle) ?? "null");
		} catch {
			return null;
		}
	};
	var lireTable = (cle) => {
		const d = lire$4(cle);
		return d && typeof d === "object" && !Array.isArray(d) ? d : {};
	};
	var lireListe = (cle) => {
		const d = lire$4(cle);
		return Array.isArray(d) ? d : [];
	};

	var ecrire$1 = (cle, v) => {
		try {
			localStorage.setItem(cle, JSON.stringify(v));
			return true;
		} catch {
			return false;
		}
	};

	var surAutreOnglet = (cles, f) => {
		window.addEventListener("storage", (e) => {
			if (e.key === null || cles.includes(e.key)) f();
		});
	};

	var VUES = "tse:archives:vues";
	var REGARDS = "tse:archives:regards";
	var PLACE$3 = 5e3, COMMENCEES = 200;
	var FIN = .95, MOITIE = .5;
	var ecrire = (cle, t, combien) => ecrire$1(cle, Object.fromEntries(Object.entries(t).slice(-combien)));
	var enPlages = (minutes) => {
		const out = [];
		for (const m of [...minutes].sort((a, b) => a - b)) {
			const d = out.at(-1);
			if (d && m <= d[1] + 1) d[1] = m;
			else out.push([m, m]);
		}
		return out;
	};
	var enMinutes = (plages) => {
		const out =   new Set();
		if (Array.isArray(plages)) {
			for (const p of plages) if (Array.isArray(p) && p[1] - p[0] < 6e3) for (let m = p[0]; m <= p[1]; m++) out.add(m);
		}
		return out;
	};
	var Vues = class {
		#table =   state(lireTable(VUES));
		get table() {
			return get(this.#table);
		}
		set table(value) {
			set(this.#table, value);
		}
		suivants =   new Set();
		id = "";
		minutes =   new Set();
		avant = -1;
		constructor() {
			surAutreOnglet([VUES], () => this.poser(lireTable(VUES)));
		}
		poser(t) {
			this.table = t;
			for (const f of this.suivants) f();
		}

		quand(f) {
			this.suivants.add(f);
		}
		est(id) {
			return !!id && Object.hasOwn(this.table, id);
		}
		combien(videos) {
			return videos.reduce((n, v) => n + (this.est(v.id) ? 1 : 0), 0);
		}

		marquer(id, oui) {
			const { [id]: _, ...t } = lireTable(VUES);
			if (oui) t[id] = Math.floor(Date.now() / 864e5);
			ecrire(VUES, t, PLACE$3);
			const { [id]: __, ...r } = lireTable(REGARDS);
			ecrire(REGARDS, r, COMMENCEES);
			if (id === this.id) this.minutes =   new Set();
			this.poser(t);
		}

		suivre(id, duree, t) {
			if (this.est(id)) return;
			if (id !== this.id) {
				this.id = id;
				this.minutes = enMinutes(lireTable(REGARDS)[id]);
				this.avant = -1;
			}
			const avance = t - this.avant;
			const suivi = this.avant >= 0 && avance > 0 && avance < 4;
			this.avant = t;
			const m = Math.floor(t / 60);
			if (suivi && !this.minutes.has(m)) {
				this.minutes.add(m);
				const { [id]: _, ...r } = lireTable(REGARDS);
				ecrire(REGARDS, {
					...r,
					[id]: enPlages(this.minutes)
				}, COMMENCEES);
			}
			if (duree && t >= duree * FIN) this.conclure(id, duree);
		}

		finir(id, duree) {
			if (id === this.id && !this.est(id)) this.conclure(id, duree || this.avant);
		}
		conclure(id, duree) {
			if (this.minutes.size >= Math.ceil(duree / 60) * MOITIE) this.marquer(id, true);
		}
	};
	var vues = new Vues();

	var CLE$6 = "tse:archives:liste";
	var PLACE$2 = 500;
	var lire$3 = () => [...new Map(lireListe(CLE$6).flatMap((x) => {
		const f = fiche(x);
		return f ? [[f.id, f]] : [];
	})).values()];
	var PlusTard = class {
		#toutes =   state(lire$3());
		get toutes() {
			return get(this.#toutes);
		}
		set toutes(value) {
			set(this.#toutes, value);
		}
		#fiches =   user_derived(() => this.toutes.filter((f) => suit(f.login)));
		get fiches() {
			return get(this.#fiches);
		}
		set fiches(value) {
			set(this.#fiches, value);
		}
		constructor() {
			surAutreOnglet([CLE$6], () => {
				this.toutes = lire$3();
			});
		}

		changer(f) {
			const l = f(lire$3()).slice(0, PLACE$2);
			ecrire$1(CLE$6, l);
			this.toutes = l;
		}
		a(id) {
			return this.toutes.some((f) => f.id === id);
		}

		basculer(f) {
			const oui = !this.a(f.id);
			this.changer((l) => [...l.filter((x) => x.id !== f.id), ...oui ? [f] : []]);
		}

		placer(id, autre, apres = false) {
			this.changer((l) => {
				const f = l.find((x) => x.id === id), reste = l.filter((x) => x.id !== id);
				if (!f) return l;
				const i = autre === void 0 ? 0 : reste.findIndex((x) => x.id === autre);
				return i < 0 ? l : reste.toSpliced(i + (apres ? 1 : 0), 0, f);
			});
		}
		oterVues() {
			this.changer((l) => l.filter((f) => !vues.est(f.id)));
		}

		apres(id) {
			return this.fiches.slice(this.fiches.findIndex((f) => f.id === id) + 1);
		}
	};
	var plusTard = new PlusTard();

	var CLE$5 = "tse:archives:reprises";
	var PLACE$1 = 60;
	var COMMENCEE = 30;
	var PAS$3 = 1e4;
	var finie = (t, duree) => !!duree && duree - t <= Math.min(300, Math.max(60, duree * .05));
	function lire$2() {
		const out = {};
		for (const x of Object.values(lireTable(CLE$5))) {
			const f = fiche(x);
			if (f && Number.isFinite(x.t) && Number.isFinite(x.vu) && x.t >= 0 && x.t < (f.duree ?? 1e400)) out[f.id] = {
				...f,
				t: x.t,
				vu: x.vu
			};
		}
		return out;
	}
	var Reprises = class {
		#table =   state(lire$2());
		get table() {
			return get(this.#table);
		}
		set table(value) {
			set(this.#table, value);
		}
		#liste =   user_derived(() => Object.values(this.table).filter((x) => !vues.est(x.id) && suit(x.login)).sort((a, b) => b.vu - a.vu));
		get liste() {
			return get(this.#liste);
		}
		set liste(value) {
			set(this.#liste, value);
		}
		id = "";
		ecoute = 0;
		avant = -1;
		attend;
		ecritLe = 0;
		retiree = false;
		constructor() {
			surAutreOnglet([CLE$5], () => {
				this.table = lire$2();
			});
			window.addEventListener("pagehide", () => this.quitter());
		}

		de(id) {
			return Object.hasOwn(this.table, id) && !vues.est(id) ? this.table[id] : void 0;
		}

		suivre(f, t) {
			if (f.id !== this.id) {
				this.quitter();
				this.id = f.id;
				this.ecoute = 0;
				this.avant = -1;
				this.retiree = false;
			}
			const avance = t - this.avant;
			if (this.avant >= 0 && avance > 0 && avance < 4) this.ecoute += avance;
			this.avant = t;
			if (this.ecoute < COMMENCEE || this.retiree) return;
			if (finie(t, f.duree)) {
				this.finir(f.id);
				return;
			}
			this.attend = {
				...f,
				t: Math.floor(t),
				vu: Date.now()
			};
			if (Date.now() - this.ecritLe >= PAS$3) this.quitter();
		}

		quitter() {
			const r = this.attend;
			if (!r) return;
			this.attend = void 0;
			this.ecritLe = Date.now();
			this.poser({
				...lire$2(),
				[r.id]: r
			});
		}

		finir(id) {
			if (this.attend?.id === id) this.attend = void 0;
			if (Object.hasOwn(this.table, id)) this.effacer(id);
		}
		oter(id) {
			if (id === this.id) {
				this.retiree = true;
				this.attend = void 0;
			}
			this.effacer(id);
		}
		effacer(id) {
			const { [id]: _, ...reste } = lire$2();
			this.poser(reste);
		}
		poser(t) {
			const garde = Object.fromEntries(Object.values(t).sort((a, b) => b.vu - a.vu).slice(0, PLACE$1).map((x) => [x.id, x]));
			ecrire$1(CLE$5, garde);
			this.table = garde;
		}
	};
	var reprises = new Reprises();

	var surYoutube = (o) => {
		if (o.liste?.startsWith("UU") && !o.video) return `https://www.youtube.com/channel/UC${o.liste.replace(/^UU(L[FV])?/, "")}/${o.liste.startsWith("UULV") ? "streams" : "videos"}`;
		const u = new URL(o.video ? "https://www.youtube.com/watch" : o.liste ? "https://www.youtube.com/playlist" : `https://www.youtube.com/channel/${o.chaine}`);
		if (o.video) u.searchParams.set("v", o.video);
		if (o.liste) u.searchParams.set("list", o.liste);
		if (o.t) u.searchParams.set("t", `${Math.floor(o.t)}s`);
		return u.href;
	};
	var copier = (texte) => navigator.clipboard.writeText(texte).then(() => true, () => false);
	var menuVideo = (video, liste) => [{
		nom: t("ouvrirYT"),
		href: surYoutube({
			video,
			liste
		}),
		faire: () => {}
	}, {
		nom: t("copierLien"),
		faire: () => void copier(surYoutube({ video }))
	}];
	var lectureDe = (f) => ({
		vue: "lecture",
		login: f.login,
		liste: f.liste,
		video: f.id
	});

	var menuCarte = (f) => [
		{
			nom: t(plusTard.a(f.id) ? "plusTardOter" : "plusTard"),
			faire: () => plusTard.basculer(f)
		},
		...reprises.de(f.id) ? [{
			nom: t("depuisDebut"),
			faire: () => {
				ouvrirFiche(f);
				chemin.aller({
					...lectureDe(f),
					t: 0
				});
			}
		}] : [],
		{
			nom: t(vues.est(f.id) ? "marquerNonVue" : "marquerVue"),
			faire: () => vues.marquer(f.id, !vues.est(f.id))
		},
		...menuVideo(f.id, f.liste)
	];
	var menuListe = (login, liste, source) => [
		{
			nom: t("ouvrirYT"),
			href: surYoutube({ liste }),
			faire: () => {}
		},
		{
			nom: t("copierLien"),
			faire: () => void copier(surYoutube({ liste }))
		},
		{
			nom: t("pasSaChaine"),
			faire: () => retirer(login, source.id)
		}
	];
	async function changerSource(c, id) {
		choisir$1(c.login, id);
		await c.ouvrir();
	}
	async function reprendre(c) {
		await oublierSources(c.login);
		await c.ouvrir();
	}
	var lien = (r) => ({
		href: adresse(r),
		onclick: chemin.clic(r)
	});

	var enVue = (f) => (el) => {
		const o = new IntersectionObserver((e) => e.some((x) => x.isIntersecting) && f(), { rootMargin: "600px 0px" });
		o.observe(el);
		return () => o.disconnect();
	};
	var PANNES = {
		blocked: "panneBlocked",
		offline: "panneOffline",
		missing: "panneMissing",
		format: "panneFormat",
		retry: "panneRetry"
	};
	var panne = (sorte, l) => t(PANNES[sorte], {}, l);

	async function verifier(brut, l) {
		const lue = lireAdresse(brut);
		if (!lue) return { erreur: t("pasAdresse", {}, l) };
		try {
			const r = await resoudre(lue);
			if (!r) return { erreur: t("adresseInconnue", {}, l) };
			const source = {
				...r,
				titre: "",
				origine: "vous",
				vod: true
			};
			const yt = await ouvrirSource(source);
			source.titre = yt.titre;
			if (r.genre === "playlist") {
				const p = await lirePlaylist(yt.playlists[0], yt);
				return {
					source,
					titre: yt.titre,
					detail: !p ? t("detailListeVide", {}, l) : t(p.quand ? "detailListeMaj" : "detailListe", {
						videos: t("nVideos", { n: p.nombre ?? p.videos.length }, l),
						quand: p.quand?.(l) ?? ""
					}, l)
				};
			}
			const [v] = await dernieres(source, 1).catch(() => []);
			return {
				source,
				titre: yt.titre,
				detail: t("detailChaine", {
					listes: yt.playlists.length ? t("nPlaylists", { n: yt.playlists.length }, l) : t("aucunePlaylist", {}, l),
					derniere: v ? t("derniereVideo", { quand: ilYACourt(v.le, l) }, l) : t("sansRecente", {}, l)
				}, l)
			};
		} catch (e) {
			return { erreur: panne(kindOf(e), l) };
		}
	}
	var STOPWORDS = Object.fromEntries(Object.entries({
		fr: `a ai aie aient aies ait alors apres as au aucun aucune aujourd auquel aura aurait aussi autre autres aux avaient avais avait avant avec avez aviez avoir avons ayant beaucoup bien bon bonne bonjour bref c ca car ce ceci cela celle celles celui cependant ces cet cette ceux chaque chez chose choses ci comme comment d dans de deja depuis derriere des desormais deux devant dire dis disait dit dites dix doit doivent donc donne donner dont du elle elles en encore enfin ensuite entre es est et etaient etais etait etant etc ete etes etre eu eux fais faisait fait faire fallait faut fois font grand grande gros gens genre hein hop ici il ils j jamais je jour juste l la la-bas laquelle le lequel les lesquels leur leurs loin lors lorsque lui m ma maintenant mais mal me meme memes merci mes met mettre mieux mis moi moins moment mon monde n ne ni nom non nos notre nous nouveau nouvelle on ont ou oui par parce parfois parle parler parmi partie partir pas passe pendant petit petite peu peut peuvent peux place plein plus plusieurs plutot point pour pourquoi pourrait pouvait pouvez pouvoir premier premiere presque pris prend prendre puis puisque qu quand quasi que quel quelle quelles quelque quelques quels qui quoi rien s sa sais sait salut sans se selon sera serait ses seulement si sinon sir soi sois soit sommes son sont sous souvent suis sur surtout t ta tant te tel telle tellement temps tes toi ton toujours tous tout toute toutes tres trois trop trouve trouver truc trucs tu un une va vais vas venir vers veut veux video videos vient vois voit voila voir vont vos votre vous vraiment vrai vu y yeux coup cote effectivement forcement finalement justement simplement exactement petits grands ouais voulait quatre cinq musique applaudissements pourrais dirais allez aller allait mettre met arrive arriver regarder regardez parait semble peut-etre abonner abonnez`,
		en: `a able about above actually after again against ago ain all almost already also although always am an and another any anybody anyone anything are aren around as at away back basically be became because become been before being below best better between big both but by call called came can cannot can't come comes could couldn d did didn different do does doesn doing don done down during each either else end enough even ever every everybody everyone everything exactly far few find first for from get gets getting give given go goes going gonna good got gotta great guess guy guys had has have haven having he hello her here hers him his how however i if in instead into is isn it its itself just keep kind kinda know known last least left less let lets like little ll look looking looks lot lots made make makes making many may maybe me mean means might mine more most much must my myself need needs never new next nice no nobody none nor not nothing now of off oh ok okay old on once one ones only onto or other others our ours out over own part people perhaps place point pretty probably put quite rather re really right s said same saw say saying says second see seen set she should show shows simply since so some somebody someone something sometimes somewhere sort start started still stuff such sure t take taken takes talk talking tell than thank thanks that the their them themselves then there these they thing things think this those though three through time times to today together too took towards tried try trying two um under until up upon us use used using ve very video videos wanna want wanted wants was wasn watch way we welcome well went were weren what whatever when where whether which while who whole whom whose why will with within without won work working works would wouldn wow yeah year years yes yet you your yours yourself music applause laughter doesn't don't didn't that's it's`,
		es: `a al algo alguien algun alguna ahi ahora antes aqui asi aunque bien bueno cada casi como con contra creo cual cuando cuanto de del desde donde dos durante el ella ellos en entonces entre era eran eres es esa ese eso esos esta estaba estan estar estas este esto estos estoy fue fueron gente gracias ha hablar hacer hace hacia han hasta hay he hemos hola hoy ir la las le les lo los luego mas me mejor menos mi mis mismo momento mucha mucho muchos muy nada ni no nos nosotros nunca o os otra otro otros para parte pero poco podemos porque por primero pues puede pueden que quien quiero se sea segun ser si sido siempre sin sobre son su sus tal tambien tan tanto te tener tengo tiempo tiene tienen toda todo todos tu tus un una uno unos usted va vamos van ver verdad vez y ya yo cosas cosa decir digo dice musica`,
		de: `aber alle alles als also am an auch auf aus bei beim bin bis bist da damit dann das dass dein dem den denn der des die dies diese dieser dieses doch dort du durch eben ein eine einem einen einer eines einfach er es etwas euch fur ganz geht genau gibt gut habe haben hat hatte hier ich ihm ihn ihr ihre im immer in ins ist ja jetzt kann kein keine konnen man mal mehr mein mich mir mit muss nach naturlich nicht nichts noch nun nur ob oder schon sehr sein seine sich sie sind so soll sondern uber um und uns unser unter viel vom von vor war waren was weil wenn wer werden wie wieder wir wird wo wurde zu zum zur zwei leute sagen machen macht musik`,
		it: `a abbiamo ad adesso ai al alla alle allora anche ancora avere aveva bene c che chi ci ciao come con cosa cose cosi da dal dalla degli dei del della delle di dire dove due e ecco ed era essere fa fare fatto gli grazie ha hai hanno ho i il in io la le lei lo loro lui ma mi mio molto ne nei nel nella no noi non nostro o ogni oggi per perche pero piu poco poi proprio puo qua qualcosa quando quanto quella quelle quelli quello questa queste questi questo qui quindi sa se sempre senza si siamo sia sono sta stato su sua sul sulla suo tempo ti tra tu tutta tutte tutti tutto un una uno va vi via voi volta musica`,
		pt: `a agora ai ainda ali alguem algum alguma antes ao aos aqui as assim ate bem boa bom cada coisa coisas com como da dar das de dela dele demais depois do dos e ela elas ele eles em entao entre era essa esse esta estao estar estava este eu faz fazer foi for gente ha hoje isso isto ja la lá lhe mais mas me mesmo meu minha muito muita na nada nao nas nem no nos nossa nosso numa o obrigado oi onde os ou outra outro para pela pelo pessoal pode por porque pouco pra primeiro quando que quem se sem sempre ser seu sua so sobre tambem tem tempo tenho ter teu toda todo todos tudo um uma vai vamos voce voces vez musica`
	}).map(([lang, list]) => [lang, new Set(list.split(/\s+/))]));
	var ALL = new Set(Object.values(STOPWORDS).flatMap((s) => [...s]));

	var isStopword = (word, lang) => (lang && STOPWORDS[lang] ? STOPWORDS[lang] : ALL).has(word);

	function detectLanguage(normalized, sample = 600) {
		const list = words(normalized.slice(0, 4e4)).slice(0, sample);
		if (list.length < 12) return void 0;
		const [first, second] = Object.entries(STOPWORDS).map(([lang, set]) => [lang, list.filter((w) => set.has(w)).length / list.length]).sort((a, b) => b[1] - a[1]);
		return first && second && first[1] > .2 && first[1] > second[1] * 1.15 ? first[0] : void 0;
	}

	var LAST_LINE = 8;
	function toDoc(meta, transcript) {
		const lines = transcript.texts.map((t) => t.replace(/\s+/g, " ").trim());
		const offsets = [];
		let at = 0;
		for (const line of lines) {
			offsets.push(at);
			at += line.length + 1;
		}
		const raw = lines.join("\n");
		const flat = normalize(raw);
		const last = transcript.starts.at(-1) ?? 0;
		return {
			meta,
			raw,
			flat,
			offsets,
			starts: transcript.starts,
			end: Math.max(meta.duration ?? 0, last + (meta.duration ? 0 : LAST_LINE)),
			lang: detectLanguage(flat) ?? (transcript.lang.split("-")[0] || void 0)
		};
	}

	function floorIndex(sorted, value) {
		let lo = 0;
		let hi = sorted.length - 1;
		while (lo < hi) {
			const mid = lo + hi + 1 >> 1;
			if (sorted[mid] <= value) lo = mid;
			else hi = mid - 1;
		}
		return lo;
	}
	var lineEnd = (doc, line) => Math.max(doc.starts[line + 1] ?? doc.end, doc.starts[line]);
	var lineText = (doc, line) => doc.raw.slice(doc.offsets[line], (doc.offsets[line + 1] ?? doc.raw.length + 1) - 1);

	function timeAt(doc, position, line = floorIndex(doc.offsets, position)) {
		const start = doc.starts[line];
		const length = (doc.offsets[line + 1] ?? doc.raw.length + 1) - 1 - doc.offsets[line];
		return start + (length > 0 ? (position - doc.offsets[line]) / length : 0) * Math.min(lineEnd(doc, line) - start, Math.max(4, length / 9));
	}

	var TOKEN = /(-?)(?:"([^"]*)(?:"|$)|«\s*([^»]*?)\s*(?:»|$)|“([^”]*)(?:”|$)|(\S+))/g;

	function parseQuery(input) {
		const query = {
			groups: [],
			excluded: []
		};
		let joinNext = false;
		for (const m of input.matchAll(TOKEN)) {
			const quoted = m[2] ?? m[3] ?? m[4];
			const bare = m[5];
			if (!m[1] && (bare === "|" || bare === "OU" || bare === "OR")) {
				joinNext = query.groups.length > 0;
				continue;
			}
			const text = (quoted ?? bare ?? "").trim();
			if (!/[\p{L}\p{N}]/u.test(text)) continue;
			const term = {
				text,
				kind: quoted === void 0 ? "word" : "exact"
			};
			if (quoted !== void 0 && !/["»”]$/.test(m[0])) term.open = true;
			if (m[1]) {
				query.excluded.push(term);
				continue;
			}
			if (joinNext) query.groups.at(-1).push(term);
			else query.groups.push([term]);
			joinNext = false;
		}
		return query;
	}
	var isEmpty = (q) => q.groups.length === 0;
	var escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

	var letters = (s) => escape(s.replace(/œ/g, "oe").replace(/æ/g, "ae")).replace(/oe/g, "(?:oe|œ)").replace(/ae/g, "(?:ae|æ)");
	var START = "(?<![\\p{L}\\p{N}])";
	var END = "(?![\\p{L}\\p{N}])";
	var REST = "[\\p{L}\\p{N}]*";
	var GAP = "[^\\p{L}\\p{N}]+";
	var MAYBE_GAP = "[^\\p{L}\\p{N}]*";
	var make = (source, needle) => ({
		pattern: new RegExp(source, "gu"),
		needle: needle && !/oe|ae|œ|æ/.test(needle) ? needle : void 0
	});

	function toMatcher(term, { whole }) {
		const flat = normalize(term.text);
		const parts = words(flat);
		if (!parts.length) return void 0;
		if (parts.some(isUnspaced)) return make(parts.map(letters).join(MAYBE_GAP), parts.length === 1 ? parts[0] : void 0);
		if (term.kind === "exact") return make(START + parts.map(letters).join(GAP) + (term.open ? REST : END), parts[0]);
		if (/^[\p{L}\p{N}]+[+#]+$/u.test(flat)) return make(START + escape(flat), flat);
		const last = parts.at(-1);
		const forms = inflections(last).map(letters).join("|");
		const tail = !whole && last.length > 1 ? `(?:${letters(last)}${REST}|(?:${forms})${END})` : `(?:${forms})${END}`;
		if (parts.length === 1) {
			const stem = inflections(last).reduce((a, b) => {
				let i = 0;
				while (i < a.length && a[i] === b[i]) i++;
				return a.slice(0, i);
			});
			return make(START + tail, stem);
		}
		return make(START + parts.slice(0, -1).map((p) => letters(p) + MAYBE_GAP).join("") + tail, parts[0]);
	}

	function splitMatcher(word) {
		const joined = words(normalize(word)).join("");
		if (joined.length < 5 || isUnspaced(joined)) return void 0;
		return make(START + [...joined].map(escape).join("[^\\p{L}\\p{N}]?") + END);
	}

	function compile(query, options, extra = []) {
		const usable = (m) => m !== void 0;
		return {
			groups: query.groups.map((terms, i) => [...terms.map((t) => toMatcher(t, options)), ...extra[i] ?? []].filter(usable)).filter((g) => g.length > 0),
			excluded: query.excluded.map((t) => toMatcher(t, { whole: true })).filter(usable),
			options
		};
	}
	function locate(doc, matchers, group) {
		const found = [];
		matchers.forEach(({ pattern, needle }, matcher) => {
			if (needle && !doc.flat.includes(needle)) return;
			for (const m of doc.flat.matchAll(pattern)) {
				if (!m[0]) continue;
				found.push({
					from: m.index,
					to: m.index + m[0].length,
					time: timeAt(doc, m.index),
					group,
					matcher
				});
			}
		});
		if (matchers.length < 2) return found;
		found.sort((a, b) => a.from - b.from || b.to - a.to);
		const kept = [];
		for (const f of found) if (!kept.length || f.from >= kept.at(-1).to) kept.push(f);
		return kept;
	}

	function windows(all, groupCount, near) {
		const counts = new Array(groupCount).fill(0);
		let covered = 0;
		let left = 0;
		const out = [];
		for (let right = 0; right < all.length; right++) {
			if (counts[all[right].group]++ === 0) covered++;
			let best = -1;
			while (covered === groupCount) {
				best = left;
				if (--counts[all[left++].group] === 0) covered--;
			}
			if (best < 0 || all[right].time - all[best].time > near) continue;
			out.push(all.slice(best, right + 1));
			counts.fill(0);
			covered = 0;
			left = right + 1;
		}
		return out;
	}

	function clusters(all, gap) {
		const out = [];
		for (const f of all) {
			const current = out.at(-1);
			if (current && f.time - current.at(-1).time <= gap && f.time - current[0].time <= gap * 3) current.push(f);
			else out.push([f]);
		}
		return out;
	}

	function union(marks) {
		const out = [];
		for (const [from, to] of marks.sort((a, b) => a[0] - b[0])) {
			const last = out.at(-1);
			if (last && from <= last[1]) last[1] = Math.max(last[1], to);
			else out.push([from, to]);
		}
		return out;
	}
	function toHit(doc, found) {
		const line = floorIndex(doc.offsets, found[0].from);
		const marks = [];
		let text = "";
		let shown = -1;
		for (const l of   new Set([line, ...found.flatMap((f) => [floorIndex(doc.offsets, f.from), floorIndex(doc.offsets, f.to - 1)])])) {
			if (shown >= 0) text += l === shown + 1 ? " " : " … ";
			const base = text.length - doc.offsets[l];
			const content = lineText(doc, l);
			const end = doc.offsets[l] + content.length;
			for (const f of found) {
				const from = Math.max(f.from, doc.offsets[l]);
				let to = Math.min(f.to, end);
				while (to < f.to && to > from && !/[\p{L}\p{N}]/u.test(doc.raw[to - 1])) to--;
				if (from < to) marks.push([from + base, to + base]);
			}
			text += content;
			shown = l;
		}
		const time = found[0].time;
		const count = new Set(found.map((f) => f.from)).size;
		return {
			videoId: doc.meta.id,
			time,
			until: found.at(-1).time,
			line,
			text,
			marks: union(marks),
			count,
			score: new Set(found.map((f) => `${f.group}:${f.matcher}`)).size + Math.min(count, 9) / 10
		};
	}
	function searchDoc(doc, { groups, excluded, options }) {
		if (!groups.length || !doc.raw) return [];
		const perGroup = groups.map((matchers, i) => locate(doc, matchers, i));
		if (perGroup.some((g) => g.length === 0)) return [];
		const all = perGroup.flat().sort((a, b) => a.from - b.from || a.to - b.to);
		let passages;
		if (options.dense) passages = clusters(all, 20);
		else if (groups.length > 1 && options.near !== 1e400) passages = windows(all, groups.length, options.near);
		else {
			passages = [];
			let previous = -1;
			for (const f of all) {
				const line = floorIndex(doc.offsets, f.from);
				if (line === previous) passages.at(-1).push(f);
				else passages.push([f]);
				previous = line;
			}
		}
		const banned = excluded.length ? locate(doc, excluded, 0) : [];
		if (banned.length) {
			if (options.near === 1e400) return [];
			passages = passages.filter((p) => {
				const from = p[0].time - options.near;
				const to = p.at(-1).time + options.near;
				return !banned.some((b) => b.time >= from && b.time <= to);
			});
		}
		return passages.map((p) => toHit(doc, p));
	}

	var parolesGardees = async (video) => (await readTranscripts([video], captionLanguage()).catch(() => void 0))?.get(video);

	async function paroles(video, signal, retente = false) {
		const connues = await parolesGardees(video);
		if (connues && (connues.texts.length || !retente)) return connues;
		const lues = await youtube("transcript", {
			videoId: video,
			lang: captionLanguage()
		}, signal);
		await saveTranscript(lues).catch(() => {});
		return lues;
	}

	var ditA = ({ starts, texts }, t) => texts[starts.findLastIndex((s) => s <= t)];

	var MOTS = "tse:archives:mots", ALERTES = "tse:archives:alertes", ECOUTES = "tse:archives:ecoutes";
	var GARDEES = 60;
	var MIN$1 = 6e4, H$1 = 60 * MIN$1, JOUR$2 = 24 * H$1;
	var FRAICHE = 7 * JOUR$2;
	var ENTRE_ECOUTES = 5e3, REPOS$1 = 10 * MIN$1;
	var ATTENTES = [
		H$1,
		3 * H$1,
		8 * H$1,
		JOUR$2,
		2 * JOUR$2
	];
	var encore = (e) => (e.essais ?? 0) <= ATTENTES.length;
	var cleDe = (mot) => words(normalize(mot)).join(" ");
	var assezLong = (cle) => cle.replaceAll(" ", "").length >= (isUnspaced(cle) ? 2 : 3);
	function extrait({ text, marks: [[de, a] = [0, 0]] }) {
		const AVANT = 45, APRES = 75;
		const debut = de > AVANT ? text.indexOf(" ", de - AVANT) + 1 : 0, coupe = text.length > a + APRES ? text.lastIndexOf(" ", a + APRES) : text.length;
		const fin = coupe < a ? text.length : coupe, tete = debut && debut <= de ? "… " : "", depuis = tete ? debut : 0;
		return {
			dit: `${tete}${text.slice(depuis, fin)}${fin < text.length ? " …" : ""}`,
			de: de - depuis + tete.length,
			a: a - depuis + tete.length
		};
	}

	function dansParoles(mot, duree, p) {
		const hits = searchDoc(toDoc({
			id: p.videoId,
			title: "",
			duration: duree
		}, p), compile({
			groups: [[{
				text: mot,
				kind: "word"
			}]],
			excluded: []
		}, {
			whole: true,
			near: 1e400
		}, [[splitMatcher(mot)]]));
		return hits[0] && {
			t: Math.max(0, Math.floor(hits[0].time) - 2),
			n: hits.reduce((n, h) => n + h.count, 0),
			...extrait(hits[0])
		};
	}
	var mots = () => lireListe(MOTS).filter((x) => typeof x === "string" && assezLong(cleDe(x))).slice(0, 5);
	var nombre$1 = (x) => typeof x === "number" && Number.isFinite(x) && x >= 0;

	var alertes = () => lireListe(ALERTES).flatMap((x) => {
		const f = fiche(x), a = x;
		return f && typeof a.mot === "string" && typeof a.dit === "string" && [
			a.t,
			a.n,
			a.de,
			a.a
		].every(nombre$1) ? [{
			...f,
			mot: a.mot,
			t: a.t,
			n: a.n,
			dit: a.dit,
			de: a.de,
			a: a.a,
			vue: a.vue === true || void 0
		}] : [];
	});
	var pareilles = (a, b) => a.id === b.id && a.mot === b.mot;
	var Alertes = class {
		#mots =   state(mots());
		get mots() {
			return get(this.#mots);
		}
		set mots(value) {
			set(this.#mots, value);
		}
		#liste =   state(alertes());
		get liste() {
			return get(this.#liste);
		}
		set liste(value) {
			set(this.#liste, value);
		}
		suivants =   new Set();
		occupe = false;
		prochaine = 0;
		constructor() {
			surAutreOnglet([MOTS, ALERTES], () => this.relire());
		}
		relire() {
			this.mots = mots();
			this.liste = alertes();
			for (const f of this.suivants) f();
		}

		quand(f) {
			this.suivants.add(f);
		}

		depuis(lue) {
			return this.mots.length ? Math.max(Date.now() - FRAICHE, (lue ?? Date.now()) - JOUR$2) : 1e400;
		}
		get neuves() {
			return this.liste.filter((a) => !a.vue && suit(a.login));
		}

		de(id) {
			return this.neuves.filter((a) => a.id === id).map((a) => a.mot);
		}

		ajouter(mot) {
			const net = mot.replace(/\s+/g, " ").trim().slice(0, 40), cle = cleDe(net), la = mots();
			if (!assezLong(cle)) return "court";
			if (la.some((m) => cleDe(m) === cle)) return "deja";
			if (la.length >= 5) return "plein";
			ecrire$1(MOTS, [...la, net]);
			this.prochaine = 0;
			this.relire();
		}

		oterMot(mot) {
			const cle = cleDe(mot);
			ecrire$1(MOTS, mots().filter((m) => cleDe(m) !== cle));
			ecrire$1(ALERTES, alertes().filter((a) => cleDe(a.mot) !== cle));
			ecrire$1(ECOUTES, Object.fromEntries(Object.entries(lireTable(ECOUTES)).map(([id, e]) => [id, {
				...e,
				mots: (e.mots ?? []).filter((m) => m !== cle)
			}])));
			this.relire();
		}
		oter(a) {
			ecrire$1(ALERTES, alertes().filter((x) => !pareilles(x, a)));
			this.relire();
		}

		voir(id) {
			if (!this.neuves.some((a) => !id || a.id === id)) return;
			ecrire$1(ALERTES, alertes().map((a) => !id || a.id === id ? {
				...a,
				vue: true
			} : a));
			this.relire();
		}

		compte() {
			const l = Object.values(lireTable(ECOUTES));
			return {
				ecoutees: l.filter((e) => e.mots?.length).length,
				attente: l.filter((e) => e.fiche && encore(e)).length
			};
		}

		tenir(cartes) {
			if (this.occupe || !this.mots.length || document.hidden || Date.now() < this.prochaine) return;
			this.prochaine = Date.now() + ENTRE_ECOUTES;
			const f = this.suivante(cartes);
			if (!f) return;
			this.occupe = true;
			navigator.locks.request("tse-archives-alerte", { ifAvailable: true }, (verrou) => verrou ? this.ecouter(f) : void 0).catch(() => {}).finally(() => {
				this.occupe = false;
			});
		}

		suivante(cartes) {
			const sues = lireTable(ECOUTES), cles = this.mots.map(cleDe), t = Date.now();
			const attente = Object.values(sues).flatMap((e) => fiche(e.fiche) ?? []);
			return [...cartes.map((c) => ficheDe(c.streamer, c.source.titre || c.streamer.nom, c.video, c.playlist?.id)).filter((f) => t - f.le < FRAICHE), ...attente].sort((a, b) => b.le - a.le).find((f) => {
				const e = Object.hasOwn(sues, f.id) ? sues[f.id] : void 0;
				return suit(f.login) && (!e || cles.some((c) => !e.mots?.includes(c)) && encore(e) && !(e.apres > t));
			});
		}
		async ecouter(f) {
			let p;
			try {
				p = await paroles(f.id, void 0, true);
			} catch (e) {
				if (kindOf(e) !== "missing") {
					this.prochaine = Date.now() + REPOS$1;
					return;
				}
			}
			const sues = lireTable(ECOUTES), e = Object.hasOwn(sues, f.id) ? sues[f.id] : { mots: [] };
			const noter = (n) => {
				const { [f.id]: _, ...t } = sues;
				ecrire$1(ECOUTES, Object.fromEntries([...Object.entries(t), [f.id, n]].slice(-1e3)));
			};
			if (!p?.texts.length) {
				const n = e.essais ?? 0;
				return noter({
					mots: [],
					essais: n + 1,
					apres: Date.now() + (ATTENTES[n] ?? 0),
					fiche: f
				});
			}
			const la = mots();
			noter({ mots: la.map(cleDe) });
			const neuves = la.filter((m) => !e.mots?.includes(cleDe(m))).flatMap((mot) => {
				const x = dansParoles(mot, f.duree, p);
				return x ? [{
					...f,
					...x,
					mot
				}] : [];
			});
			const avant = alertes(), plus = neuves.filter((a) => !avant.some((b) => pareilles(a, b)));
			if (!plus.length) return;
			ecrire$1(ALERTES, [...plus, ...avant].sort((a, b) => (b.le ?? 0) - (a.le ?? 0)).slice(0, GARDEES));
			this.relire();
		}
	};
	var alerte = new Alertes();

	var TIMBRE = "tse:suiviests", BAIL = "tse:suiviesrun", ABONNEMENTS = "tse:subsrun";
	var lire$1 = (cle) => {
		try {
			return localStorage.getItem(cle) ?? "";
		} catch {
			return "";
		}
	};

	var VU = "tse:archives:releve";
	var depuis = () => {
		const d = Number(lire$1(VU));
		if (d) return d - 5e3;
		try {
			localStorage.setItem(VU, String(Date.now()));
		} catch {
			return 0;
		}
		return Date.now();
	};

	var timbre = () => {
		const [v, t, n] = lire$1(TIMBRE).split(":").map(Number);
		return {
			le: v === 1 && t ? t : 0,
			entier: v === 1 && !!t && n === 0
		};
	};

	var tenu = (cle) => {
		const t = Number(lire$1(cle).split(":")[1]);
		return t > 0 && Date.now() - t < 15e4;
	};
	var OUVERTE = Date.now();
	var depuisOuverture = (ms) => Date.now() - OUVERTE > ms;

	var REPRISES = [
		3e3,
		2e4,
		6e4,
		3e5
	];

	var CALME = [12e3, 3e4];
	var seDeconnecte = () => !!document.querySelector("[data-a-target=\"login-button\"]");

	var connecte = () => barreVue() || depuisOuverture(6e3) && !seDeconnecte() && !!document.querySelector("[data-a-target=\"user-menu-toggle\"]");
	var demander = (action, arg) => new Promise((ok) => {
		const id = 4e9 + Math.floor(Math.random() * 1e9);
		const fin = (v) => {
			clearInterval(minuteur);
			removeEventListener("message", ecoute);
			ok(v);
		};
		let patience = 150;
		const minuteur = setInterval(() => {
			if (!document.hidden && --patience < 0) fin();
		}, 1e3);
		const ecoute = (e) => {
			if (e.source === window && e.data?.tse === "tse-panneau-res" && e.data.id === id) fin(e.data.ok ? e.data.data : void 0);
		};
		addEventListener("message", ecoute);
		postMessage({
			tse: "tse-panneau-req",
			id,
			action,
			arg
		}, location.origin);
	});
	var Releve = class {
		#etat =   state("rien");
		get etat() {
			return get(this.#etat);
		}
		set etat(value) {
			set(this.#etat, value, true);
		}
		#tot =   state(true);
		get tot() {
			return get(this.#tot);
		}
		set tot(value) {
			set(this.#tot, value, true);
		}
		#connues =   state(0);
		get connues() {
			return get(this.#connues);
		}
		set connues(value) {
			set(this.#connues, value, true);
		}
		#le =   state(0);
		get le() {
			return get(this.#le);
		}
		set le(value) {
			set(this.#le, value, true);
		}
		#arret =   state("");
		get arret() {
			return get(this.#arret);
		}
		set arret(value) {
			set(this.#arret, value, true);
		}
		#bientot =   state(false);
		get bientot() {
			return get(this.#bientot);
		}
		set bientot(value) {
			set(this.#bientot, value, true);
		}
		essais = 0;
		reprise = 0;
		lireEtat() {
			const { le, entier } = timbre();
			this.le = le;
			this.connues = suivies().length;
			if (this.etat === "cours") return;
			const oui = connecte();
			this.etat = entier && le >= depuis() ? "entiere" : this.essais ? "partielle" : oui || this.connues && !depuisOuverture(12e3) ? "attente" : this.connues ? "partielle" : "rien";
			if (this.etat === "entiere") this.essais = 0;
			this.bientot = this.etat === "partielle" && oui && this.essais <= REPRISES.length;
		}

		veiller(ailleurs = false) {
			this.lireEtat();
			this.tot = !this.connues && !depuisOuverture(12e3) && !seDeconnecte();
			if (this.etat !== "attente" && !(this.bientot && Date.now() >= this.reprise)) return;
			if (!connecte() || document.hidden || tenu(BAIL) || ailleurs && (!depuisOuverture(12e3) || tenu(ABONNEMENTS))) return;
			this.lancer();
		}

		async relever() {
			if (this.etat === "cours") return;
			this.essais = 0;
			await this.lancer();
		}
		async lancer() {
			this.etat = "cours";
			this.bientot = false;
			const r = await demander("releverSuivies", { calme: CALME[Math.min(this.essais, CALME.length - 1)] });
			this.arret = r?.arret ?? "";
			if (r?.occupe) this.reprise = Date.now() + 2e3;
			else this.reprise = Date.now() + (REPRISES[this.essais++] ?? 0);
			if (this.arret.startsWith("renvoyé")) this.essais = REPRISES.length + 1;
			this.etat = "partielle";
			this.lireEtat();
		}
	};
	var releve = new Releve();

	var PROMESSE = typeof browser !== "undefined" && !!browser.runtime;
	var CLE$4 = "tse:archives:acces";

	var REFUS = "tse:archives:refus";

	var MOI = (PROMESSE ? browser : chrome).runtime.id;
	var ORIGINE = (PROMESSE ? browser : chrome).runtime.getURL("").replace(/\/$/, "");
	var coupee = () => {
		try {
			return !(PROMESSE ? browser : chrome).runtime?.id;
		} catch {
			return true;
		}
	};
	var parler = async (m) => {
		try {
			return await (PROMESSE ? browser : chrome).runtime.sendMessage(m);
		} catch {
			return;
		}
	};
	var question;

	var demanderAcces = () => {
		if (coupee()) {
			acces.coupee = true;
			return Promise.resolve(void 0);
		}
		return question ??= parler({
			type: "tse-archives-fond",
			action: "autoriser"
		}).then((r) => r?.acces).finally(() => {
			question = void 0;
		});
	};
	var refus = () => {
		try {
			return localStorage.getItem(REFUS) === MOI;
		} catch {
			return false;
		}
	};
	var noterRefus = (oui) => {
		try {
			if (oui) localStorage.setItem(REFUS, MOI);
			else localStorage.removeItem(REFUS);
		} catch {}
	};
	var prevenir = () => {};
	var poser = (nouveau) => {
		if (acces.etat === nouveau) return;
		acces.etat = nouveau;
		if (nouveau !== "oui") fermerLecteurCache();
		try {
			localStorage.setItem(CLE$4, nouveau);
		} catch {}
		prevenir();
	};

	var choisi = false;

	var trancher = (oui) => {
		choisi = true;
		noterRefus(!oui);
		poser(oui ? "oui" : "non");
	};
	var refuser = () => trancher(false);

	async function liens(l) {
		const choix = lireChoix();
		const logins = [...  new Set([...Object.keys(choix), ...suivies()])].slice(0, 600);
		const gens = await streamers(logins);
		const barre = new Map((await barreGardee())?.v.cartes.map((c) => [c.source.id, c.video]) ?? []);
		const lignes = await Promise.all(logins.map(async (login) => {
			const c = choix[login];
			const trouvees = (await dejaTrouvees(login))?.filter((x) => !c?.non?.includes(x.id)) ?? [];
			const s = c?.vous ?? ordonnees(c, trouvees)[0];
			if (!s) return void 0;
			const g = gens.get(login);
			const lire = async (cle) => (await relire(`${cle}:${s.id}`))?.v;
			const o = await lire("onglet") ?? await lire("debut");
			const n = o?.suite ? 0 : s.partielle ? o?.playlists.filter((p) => listeVod(p.titre)).length : o?.playlists.length;
			const v = barre.get(s.id);
			return {
				login,
				nom: g?.nom ?? login,
				id: s.id,
				genre: s.genre,
				titre: o?.chaine?.titre || (/^\W*(ma |la )?(cha[iî]ne )?(you ?tube|yt)( channel)?\W*$/i.test(s.titre) ? "" : s.titre),
				origine: s.origine,
				detail: !suit(login) ? t("plusSuivie", {}, l) : v ? t("derniereVideo", { quand: quandVideo(v, l) }, l) : n ? t(s.partielle ? "playlistsRediff" : "nPlaylists", { n }, l) : s.partielle ? t("rediffDirects", {}, l) : ""
			};
		}));
		const tri = (o) => o === "vous" || o === "confirmee" ? 0 : 1;
		return lignes.filter((x) => x !== void 0).sort((a, b) => tri(a.origine) - tri(b.origine) || compare(a.nom, b.nom));
	}
	var garde = async () => ({
		reponses: await combien$1(),
		sousTitres: await existe("tse-repere") ? await cacheCount().catch(() => 0) : 0
	});
	async function repondre(action, arg) {
		const l = langueDe(arg.langue) ?? "en";
		switch (action) {
			case "acces":
				trancher(!!arg.oui);
				return { ok: true };
			case "etat": return {
				ok: true,
				refus: refus(),
				garde: acces.etat === "oui" ? null : await garde()
			};
			case "refuser":
				refuser();
				return { ok: true };
			case "liens":
				releve.veiller();
				return {
					ok: true,
					liens: await liens(l),
					journal: lireJournal(),
					repos: reposJusqua(),
					garde: await garde(),
					suivies: {
						connues: releve.connues,
						etat: releve.etat,
						le: releve.le,
						arret: releve.arret,
						bientot: releve.bientot
					}
				};
			case "mots": return {
				ok: true,
				mots: alerte.mots,
				...alerte.compte()
			};
			case "ajouterMot": {
				const non = alerte.ajouter(String(arg.mot ?? ""));
				return {
					ok: !non,
					non,
					mots: alerte.mots,
					...alerte.compte()
				};
			}
			case "retirerMot":
				alerte.oterMot(String(arg.mot ?? ""));
				return {
					ok: true,
					mots: alerte.mots,
					...alerte.compte()
				};
			case "relever":
				await releve.relever();
				return { ok: true };
			case "verifier": {
				const s = (await streamers([arg.login])).get(arg.login);
				if (!s) return {
					ok: false,
					erreur: t("twitchInconnue", {}, l)
				};
				if (!suit(s.login)) return {
					ok: false,
					erreur: t("pasSuivieNom", { nom: s.nom }, l)
				};
				const r = await verifier(arg.url, l);
				return "erreur" in r ? {
					ok: false,
					erreur: r.erreur
				} : {
					ok: true,
					nom: s.nom,
					...r
				};
			}
			case "ajouter":
				ajouterLien(arg.login, arg.source);
				break;
			case "retirer":
				retirer(arg.login, arg.id);
				break;
			case "effacer":
				await oublier();
				if (await existe("tse-repere")) await clearCache().catch(() => {});
				oublierJournal();
				break;
			default: return {
				ok: false,
				erreur: "inconnu"
			};
		}
		if (arg.login) await oublierSources(arg.login).catch(() => {});
		accueil.oublier();
		favoris.oublier();
		fonds.oublier();
		ceJour.oublier();
		parJeu.oublier();
		acces.version++;
		if (!arg.login) prevenir();
		return { ok: true };
	}

	function ecouter(change) {
		prevenir = change;
		try {
			if (localStorage.getItem(CLE$4) === "oui") acces.etat = "oui";
		} catch {}
		(PROMESSE ? browser : chrome).runtime.onMessage.addListener(((m, _, rendre) => {
			if (m?.type !== "tse-archives") return void 0;
			const p = repondre(m.action, m.arg ?? {}).catch((e) => ({
				ok: false,
				erreur: String(e?.message ?? e)
			}));
			if (PROMESSE) return p;
			p.then(rendre);
			return true;
		}));
		window.addEventListener("storage", (e) => {
			if (e.key === REFUS && acces.etat !== "oui" && acces.etat !== "attente") poser(refus() ? "non" : "demander");
		});
		window.addEventListener("message", (e) => {
			if (e.data?.action !== "resetOptions" || acces.etat !== "non") return;
			if (e.data.tse === "tse-panneau-req" ? e.source !== window : e.data.tse !== "tse-incruste-req" || e.origin !== ORIGINE) return;
			noterRefus(false);
			poser("demander");
		});
		parler({
			type: "tse-archives-fond",
			action: "etat"
		}).then((r) => {
			const a = r?.acces;
			if (choisi) return;
			if (a) trancher(true);
			else if (a === false) poser(refus() ? "non" : "demander");
			else if (acces.etat === "attente") acces.etat = "non";
		});
	}

	var ESSAIS$1 = 12;
	var hasard = (l) => l[Math.floor(Math.random() * l.length)];
	var melange = (l) => l.map((x) => [Math.random(), x]).sort((a, b) => a[0] - b[0]).map(([, x]) => x);
	async function archives(s) {
		if (s.genre === "chaine" && !s.partielle) return { videos: (await toutesLesVideos(s.id))?.videos ?? [] };
		const yt = await ouvrirSource(s), p = hasard(yt.playlists);
		return {
			videos: p && (await lirePlaylist(p, yt))?.videos || [],
			liste: p?.id
		};
	}
	var Surprise = class {
		#cherche =   state(false);
		get cherche() {
			return get(this.#cherche);
		}
		set cherche(value) {
			set(this.#cherche, value, true);
		}
		#rien =   state(false);
		get rien() {
			return get(this.#rien);
		}
		set rien(value) {
			set(this.#rien, value, true);
		}
		#derniere =   state("");
		get derniere() {
			return get(this.#derniere);
		}
		set derniere(value) {
			set(this.#derniere, value, true);
		}
		deja =   new Set();
		async tirer(tient) {
			if (this.cherche) return void 0;
			this.cherche = true;
			this.rien = false;
			try {
				const toutes = await Promise.all(melange(suivies()).map(async (l) => [l, await sourcesConnues(l)]));
				for (const [login] of [...toutes.filter(([, oui]) => oui), ...toutes.filter(([, oui]) => oui === void 0)].slice(0, ESSAIS$1)) {
					const f = await this.chez(login, tient).catch(() => void 0);
					if (!f) continue;
					this.deja.add(f.id);
					this.derniere = f.id;
					return f;
				}
				this.rien = true;
				return;
			} finally {
				this.cherche = false;
			}
		}
		async chez(login, tient) {
			const s = (await streamers([login])).get(login), source = s && (await sourcesDe(s))[0];
			if (!source) return void 0;
			const { videos, liste } = await archives(source);
			const v = hasard(videos.filter((x) => (x.duree ?? 0) > 180 && !vues.est(x.id) && !reprises.de(x.id) && !this.deja.has(x.id) && tient(x)));
			return v && ficheDe(s, source.titre || s.nom, v, liste);
		}
	};
	var surprise = new Surprise();

	var TEMPS = [
		15,
		30,
		45,
		60,
		90,
		120,
		180,
		240
	];
	var Temps = class {
		#minutes =   state(0);
		get minutes() {
			return get(this.#minutes);
		}
		set minutes(value) {
			set(this.#minutes, value, true);
		}
		tient = (v) => !this.minutes || !!v.duree && v.duree - (reprises.de(v.id)?.t ?? 0) <= this.minutes * 60;
	};
	var temps = new Temps();
	var dureeDite = (minutes) => tempsDit(minutes * 60);

	var TRACES = {
		loupe: "M2 10.5a8.5 8.5 0 1 1 15.176 5.262l4.531 4.531-1.414 1.414-4.531-4.531A8.5 8.5 0 0 1 2 10.5Zm8.5 6.5a6.5 6.5 0 1 1 0-13 6.5 6.5 0 0 1 0 13Z",
		croix: "M6.414 5 5 6.414l5.588 5.588L5 17.59l1.414 1.414 5.588-5.588 5.588 5.588 1.414-1.414-5.588-5.588 5.588-5.588L17.59 5l-5.588 5.588L6.414 5Z",
		lire: "M7 20.528V3.472c0-.38.405-.603.703-.388L20 12 7.703 20.916c-.298.215-.703-.008-.703-.388Z",
		points: "M10 5a2 2 0 1 1 4 0 2 2 0 0 1-4 0Zm0 7a2 2 0 1 1 4 0 2 2 0 0 1-4 0Zm2 5a2 2 0 1 0 0 4 2 2 0 0 0 0-4Z",
		partager: "M13 6v10h-2V6L9.5 7.5 8 6l4-4 4 4-1.5 1.5L13 6ZM6 8h3v2H6v10h12V10h-3V8h3a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V10a2 2 0 0 1 2-2Z",
		gauche: "M10.207 12.207 16 6.414 14.586 5l-7.207 7.207 7.207 7.207L16 18l-5.793-5.793Z",
		droite: "M13.793 12.207 8 6.414 9.414 5l7.207 7.207-7.207 7.207L8 18l5.793-5.793Z",
		replier: "M3 5h2v14H3V5Zm19.414 7-6.707-6.707-1.414 1.414L18.586 11H7v2h11.586l-4.293 4.293 1.414 1.414L22.414 12Z",
		deplier: "M21.414 5h-2v14h2V5ZM8.707 5.293 2 12l6.707 6.707 1.414-1.414L5.828 13h11.586v-2H5.828l4.293-4.293-1.414-1.414Z",
		chevron: "m12.207 15.621 5.207-5.207L16 9l-3.793 3.793L8.414 9 7 10.414l5.207 5.207Z",
		tri: "m7 10 5-5 5 5h-3l-2-2-2 2H7Zm10 4-5 5-5-5h3l2 2 2-2h3Z",
		dehors: "M6 4h14v14h-2V7.5L5.5 20 4 18.5 16.5 6H6V4Z",
		note: "M12 1C5.925 1 1 5.925 1 12s4.925 11 11 11 11-4.925 11-11S18.075 1 12 1Zm1 5v2h-2V6h2Zm0 4v8h-2v-8h2Z",
		pile: "M6 2h12v2H6zM4 6h16v2H4zM2 10h20v12H2zm8 3v6l5-3z",
		arret: "M6 6h12v12H6z",
		haut: "M12 5 4.500 12.500l1.400 1.400L11 8.800V20h2V8.800l5.100 5.100 1.400-1.400z",
		bas: "m12 19 7.500-7.500-1.400-1.400-5.100 5.100V4h-2v11.200l-5.100-5.100-1.400 1.400z",
		copier: "M8 2h12v14h-4v6H4V8h4zm2 2v4h6v6h2V4zM6 10v10h8V10z",
		lignes: "M4 5h16v2H4zm0 6h16v2H4zm0 6h10v2H4z",
		signet: "M6 2h12a1 1 0 0 1 1 1v18.500L12 17l-7 4.500V3a1 1 0 0 1 1-1Zm1 2v13.800l5-3.200 5 3.200V4H7Z",
		signetPlein: "M6 2h12a1 1 0 0 1 1 1v18.500L12 17l-7 4.500V3a1 1 0 0 1 1-1Z",
		de: "M5 3h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm0 2v14h14V5H5Zm3.200 1.700a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3Zm7.600 0a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3ZM12 10.500a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3Zm-3.800 3.800a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3Zm7.600 0a1.500 1.500 0 1 1 0 3 1.500 1.500 0 0 1 0-3Z",
		drapeau: "M5 2h2v1.500h12.500L16.500 9l3 5.500H7V22H5V2Zm2 3.500v7h9.200L14.300 9l1.900-3.500H7Z",
		avance: "M4 5.500v13L12.500 12 4 5.500Zm8.500 0v13L21 12l-8.500-6.500Z",
		parole: "M4 3h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-5 4.500V17H4a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Z",
		deux: "M2 4h20v16H2V4Zm2 2v12h7V6H4Zm9 0v12h7V6h-7Z",
		coche: "m9.500 17.500-5.500-5.500 1.400-1.400 4.100 4.100 9.100-9.100L20 7z"
	};

	var root$30 =   from_tree([[
		"svg",
		{
			class: "ta-icone",
			viewBox: "0 0 24 24",
			fill: "currentColor",
			"aria-hidden": "true"
		},
		["path", { "fill-rule": "evenodd" }]
	]], 4);
	function Icone($$anchor, $$props) {
		push($$props, true);
		let taille = prop($$props, "taille", 3, 20);
		var svg = root$30();
		var path = only_child(svg);
		template_effect(() => {
			set_attribute(svg, "width", taille());
			set_attribute(svg, "height", taille());
			set_attribute(path, "d", TRACES[$$props.nom]);
		});
		append($$anchor, svg);
		pop();
	}

	var root$29 =   from_tree([[
		"button",
		{ type: "button" },
		,
	]]);
	var root_1$22 =   from_tree([[
		"div",
		{ class: "ta-champ" },
		,
		" ",
		["input", {
			type: "search",
			autocomplete: "off",
			spellcheck: "false",
			enterkeyhint: "search"
		}],
		" ",
		,
	]]);
	function Champ($$anchor, $$props) {
		push($$props, true);
		let valeur = prop($$props, "valeur", 15, ""), large = prop($$props, "large", 3, 265);
		let champ;
		var div = root_1$22();
		let styles;
		var node = child(div);
		Icone(node, { nom: "loupe" });
		var input = sibling(node, 2);
		remove_input_defaults(input);
		bind_this(input, ($$value) => champ = $$value, () => champ);
		var node_1 = sibling(input, 2);
		var consequent = ($$anchor) => {
			var button = root$29();
			Icone(child(button), { nom: "croix" });
			reset(button);
			template_effect(($0) => set_attribute(button, "aria-label", $0), [() => t("clear")]);
			delegated("click", button, () => {
				valeur("");
				champ.focus();
			});
			append($$anchor, button);
		};
		if_block(node_1, ($$render) => {
			if (valeur()) $$render(consequent);
		});
		reset(div);
		template_effect(() => {
			styles = set_style(div, "", styles, { width: `${large() ?? ""}px` });
			set_attribute(input, "placeholder", $$props.texte);
			set_attribute(input, "aria-label", $$props.texte);
		});
		delegated("keydown", input, (e) => {
			if (e.key === "Enter" && !e.isComposing) $$props.entree?.();
			else if (e.key === "Escape" && valeur()) {
				valeur("");
				e.stopPropagation();
			}
		});
		bind_value(input, valeur);
		append($$anchor, div);
		pop();
	}
	delegate(["keydown", "click"]);

	var mois = () => {
		const noms =   new Map(), doubles =   new Set();
		for (const l of [
			"fr",
			"en",
			"de",
			"es",
			"it",
			"pt",
			"pl",
			"ru"
		]) for (const month of ["long", "short"]) for (const o of [{ month }, {
			month,
			day: "numeric"
		}]) {
			const f = new Intl.DateTimeFormat(l, {
				...o,
				timeZone: "UTC"
			});
			for (let m = 1; m <= 12; m++) {
				const nom = words(normalize(f.formatToParts(Date.UTC(2027, m - 1, 15)).find((p) => p.type === "month").value)).join(" ");
				if (noms.has(nom) && noms.get(nom) !== m) doubles.add(nom);
				noms.set(nom, m);
			}
		}
		for (const nom of doubles) noms.delete(nom);
		return noms;
	};

	var outils;
	var preparer = () => {
		const noms = mois(), tous = [...noms.keys()].sort((a, b) => b.length - a.length).join("|");
		return {
			noms,
			jourMois: new RegExp(`(?<!\\p{N})(\\d{1,2})(?:er|st|nd|rd|th|o)? (?:de |of |di )?(${tous})(?: de| del| do| of)? (\\d{4})(?!\\p{N})`, "gu"),
			moisJour: new RegExp(`(?<![\\p{L}\\p{N}])(${tous}) (\\d{1,2})(?:st|nd|rd|th)? (\\d{4})(?!\\p{N})`, "gu")
		};
	};

	var DIT_LIVE = /(?<!\p{L})(?:lives?|vods?|stream\p{L}*|gestreamt|replays?|redif\p{L}*|diffus\p{L}*|directs?|directo|diretta|ao vivo|transmi\p{L}*|emitid\p{L}*|ubertragung|aufzeichnung|date)(?!\p{L})|трансляц|стрим|эфир|配信|放送|直播|录播/u;
	var COURTE$1 = 40;
	var iso$1 = (a, m, j) => {
		const an = a < 100 ? 2e3 + a : a, d = new Date(Date.UTC(an, m - 1, j));
		return an > 2004 && an < 2100 && d.getUTCMonth() === m - 1 && d.getUTCDate() === j ? [d.toISOString().slice(0, 10)] : [];
	};

	function datesEcrites(texte, titre = false) {
		const out =   new Map(), { noms, jourMois, moisJour } = outils ??= preparer();
		const poser = (...jours) => {
			if (jours.length) out.set([...new Set(jours)].sort().join(), [...new Set(jours)].sort());
		};
		for (const brute of texte.split("\n")) {
			const ligne = brute.replace(/https?:\/\/\S+/g, " "), p = words(normalize(ligne)).join(" ");
			if (!titre && p.length > COURTE$1 && !DIT_LIVE.test(p)) continue;
			for (const [, j, m, a] of ligne.matchAll(/(?<!\d[/.-]?)(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![/.-]?\d)/g)) poser(...iso$1(+a, +m, +j), ...iso$1(+a, +j, +m));
			for (const [, a, m, j] of ligne.matchAll(/(?<!\d[/.-]?)(\d{4})(?:[/.-]|年\s?)(\d{1,2})(?:[/.-]|月\s?)(\d{1,2})(?![/.-]?\d)/g)) poser(...iso$1(+a, +m, +j));
			for (const [, j, m, a] of p.matchAll(jourMois)) poser(...iso$1(+a, noms.get(m), +j));
			for (const [, m, j, a] of p.matchAll(moisJour)) poser(...iso$1(+a, noms.get(m), +j));
		}
		return [...out.values()];
	}

	var H = 36e5, JOUR$1 = 24 * H;

	var COUPURE = 9e5;

	var AVANT$3 = 21 * JOUR$1;

	var MARGE$1 = 600;
	function lireLives(u) {
		const lives = [];
		for (const v of (u.videos?.edges ?? []).flatMap((e) => e.node ?? []).sort((a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt))) {
			const debut = Date.parse(v.createdAt), chapitres = (v.moments?.edges ?? []).map((e) => e.node), jeux = {};
			const compter = (g, s) => {
				if (jeuDe(g)) for (const nom of   new Set([plat(g.displayName), plat(g.name)])) jeux[nom] = (jeux[nom] ?? 0) + s;
			};
			const dits = chapitres.reduce((s, c) => s + c.durationMilliseconds / 1e3, 0);
			for (const c of chapitres) compter(c.details?.game, c.durationMilliseconds / 1e3 || Math.max(0, v.lengthSeconds - dits));
			if (!chapitres.length) compter(v.game, v.lengthSeconds);
			const fin = debut + v.lengthSeconds * 1e3, avant = lives.at(-1);
			if (avant && debut - avant.fin < COUPURE) {
				avant.fin = fin;
				for (const [nom, s] of Object.entries(jeux)) avant.jeux[nom] = (avant.jeux[nom] ?? 0) + s;
			} else lives.push({
				debut,
				fin,
				titre: v.title ?? "",
				jeux
			});
		}
		const fin = Date.parse(u.lastBroadcast?.startedAt ?? "");
		return {
			lives,
			fin: Number.isFinite(fin) ? fin : void 0
		};
	}
	var JEU = "id name displayName tags(tagType:CONTENT){tagName}";

	async function livesDe(logins) {
		const [d] = await gql([{
			query: `query TseArchivesLives($l:[String!]){users(logins:$l){login lastBroadcast{startedAt} videos(first:30,type:ARCHIVE,sort:TIME){edges{node{createdAt lengthSeconds title game{${JEU}} moments(momentRequestType:VIDEO_CHAPTER_MARKERS,first:30){edges{node{durationMilliseconds details{... on GameChangeMomentDetails{game{${JEU}}}}}}}}}}}}`,
			variables: { l: logins }
		}]);
		const users = d?.users;
		if (!users) throw new Error("Twitch : réponse illisible");
		return new Map(users.flatMap((u) => u ? [[u.login, lireLives(u)]] : []));
	}
	var iso = (t) => {
		const d = new Date(t), deux = (n) => String(n).padStart(2, "0");
		return `${d.getFullYear()}-${deux(d.getMonth() + 1)}-${deux(d.getDate())}`;
	};
	var midi = (jour) => (  new Date(`${jour}T12:00`)).getTime();
	var secondes = (l) => (l.fin - l.debut) / 1e3;
	function liveDe(v, { lives, fin }) {
		const { le, duree } = v;
		if (!le || !duree) return void 0;
		const avant = lives.filter((l) => l.debut < le);
		const parJeu = () => {
			const titre = ` ${plat(v.titre)} `;
			const jeu = [...new Set(avant.flatMap((l) => Object.keys(l.jeux)))].filter((nom) => titre.includes(` ${nom} `)).sort((a, b) => b.length - a.length)[0];
			const l = jeu ? avant.filter((x) => le - x.debut < AVANT$3 && jeu in x.jeux) : [];
			return l.length === 1 && duree <= l[0].jeux[jeu] + MARGE$1 ? l[0] : void 0;
		};
		const dites = [...v.ecrites ?? [], ...datesEcrites(v.titre, true)], jours = dites[0]?.filter((j) => dites.every((d) => d.includes(j)));
		const jeu = parJeu();
		if (!jours?.length) return jeu && {
			debut: jeu.debut,
			jour: jeu.debut,
			titre: jeu.titre
		};
		const ceux = avant.filter((l) => jours.includes(iso(l.debut)));
		if (ceux.length) {
			const l = ceux.includes(jeu) ? jeu : ceux.reduce((a, b) => secondes(b) > secondes(a) ? b : a);
			return new Set(ceux.map((x) => iso(x.debut))).size === 1 && duree <= secondes(l) + MARGE$1 && (!jeu || iso(jeu.debut) === iso(l.debut)) ? {
				debut: l.debut,
				jour: l.debut,
				titre: l.titre
			} : void 0;
		}
		const jour = fin && fin < le && !jeu && !lives.some((l) => Math.abs(l.fin - fin) < COUPURE) ? jours.find((j) => j === iso(fin) || j === iso(fin - 8 * H)) : void 0;
		return jour ? {
			debut: fin,
			jour: midi(jour)
		} : void 0;
	}

	var ABSENCE = "tse:absence", VISITES = "tse:visits";
	var ABSENCES = "tse:archives:absences", MANQUES = "tse:archives:manques", JUGEES = "tse:archives:jugees";
	var SIGNAL = "tse-archives-manques";
	var MIN = 6e4, JOUR = 1440 * MIN;
	var GARDE = 21 * JOUR, PLACES = 40;
	var PAS$2 = 5e3, REPOS = 10 * MIN;
	var nombre = (x) => typeof x === "number" && Number.isFinite(x) && x > 0;
	var recente = (t) => Date.now() - t < GARDE;
	var absences = () => lireListe(ABSENCES).filter((x) => {
		const a = x;
		return !!a && nombre(a.debut) && nombre(a.fin) && a.fin > a.debut && recente(a.fin);
	});
	var gardes = () => lireListe(MANQUES).flatMap((x) => {
		const f = fiche(x), m = x;
		return f && nombre(m.debut) && nombre(m.jour) && recente(m.debut) ? [{
			...f,
			debut: m.debut,
			jour: m.jour,
			direct: typeof m.direct === "string" ? m.direct : void 0,
			vue: m.vue === true || void 0
		}] : [];
	});
	var Manques = class {
		#liste =   state(gardes());
		get liste() {
			return get(this.#liste);
		}
		set liste(value) {
			set(this.#liste, value);
		}
		absences = absences();
		occupe = false;
		prochaine = 0;
		minute = 0;
		constructor() {
			surAutreOnglet([MANQUES, ABSENCES], () => this.relire());
		}
		relire() {
			this.absences = absences();
			this.liste = gardes();
			window.dispatchEvent(new Event(SIGNAL));
		}

		get siens() {
			return this.liste.filter((m) => !m.vue && suit(m.login));
		}

		noter() {
			const a = lireTable(ABSENCE), connues = absences();
			if (!nombre(a.debut) || !nombre(a.fin) || a.fin <= a.debut || !recente(a.fin) || connues.some((x) => x.debut === a.debut)) return;
			ecrire$1(ABSENCES, [{
				debut: a.debut,
				fin: a.fin
			}, ...connues].slice(0, 10));
			this.absences = absences();
		}

		depuis(lue) {
			this.noter();
			return this.absences.length ? Math.max(Math.min(...this.absences.map((a) => a.debut)), (lue ?? Date.now()) - JOUR) : 1e400;
		}

		voir(id) {
			if (!this.liste.some((m) => m.id === id && !m.vue)) return;
			ecrire$1(MANQUES, gardes().map((m) => m.id === id ? {
				...m,
				vue: true
			} : m));
			this.relire();
		}
		oter(id) {
			ecrire$1(MANQUES, gardes().filter((m) => m.id !== id));
			this.relire();
		}

		tenir(cartes) {
			const t = Date.now();
			if (this.occupe || document.hidden || t < this.prochaine) return;
			this.prochaine = t + PAS$2;
			if (t - this.minute > MIN) {
				this.minute = t;
				this.noter();
			}
			const l = this.aJuger(cartes);
			if (!l.length) return;
			this.occupe = true;
			navigator.locks.request("tse-archives-manques", { ifAvailable: true }, (verrou) => verrou ? this.juger(l) : void 0).catch(() => {
				this.prochaine = Date.now() + REPOS;
			}).finally(() => {
				this.occupe = false;
			});
		}

		aJuger(cartes) {
			if (!this.absences.length) return [];
			const depuis = Math.min(...this.absences.map((a) => a.debut)), jugees = lireTable(JUGEES), visites = lireTable(VISITES);
			const l = cartes.filter((c) => c.video.le > depuis && !Object.hasOwn(jugees, c.video.id) && suit(c.streamer.login) && score(visites[c.streamer.login]) > 0);
			const logins = new Set([...new Set(l.map((c) => c.streamer.login))].slice(0, 10));
			return l.filter((c) => logins.has(c.streamer.login));
		}
		async juger(l) {
			const lives = await livesDe([...new Set(l.map((c) => c.streamer.login))]);
			const rendues = l.filter((c) => lives.has(c.streamer.login));
			if (rendues.length < l.length) this.prochaine = Date.now() + REPOS;
			const trouves = rendues.flatMap((c) => {
				const o = liveDe(c.video, lives.get(c.streamer.login));
				return o && this.absences.some((a) => o.debut >= a.debut && o.debut < a.fin) ? [{
					...ficheDe(c.streamer, c.source.titre || c.streamer.nom, c.video, c.playlist?.id),
					debut: o.debut,
					jour: o.jour,
					direct: o.titre
				}] : [];
			});
			ecrire$1(JUGEES, Object.fromEntries([...Object.entries(lireTable(JUGEES)), ...rendues.map((c) => [c.video.id, Date.now()])].slice(-400)));
			if (!trouves.length) return;
			ecrire$1(MANQUES, [...trouves, ...gardes().filter((m) => !trouves.some((x) => x.id === m.id))].sort((a, b) => b.debut - a.debut).slice(0, PLACES));
			this.relire();
		}
	};
	var manques = new Manques();

	function vieillir() {
		let minute =   state(0);
		user_effect(() => {
			const m = setInterval(() => update(minute), 6e4);
			return () => clearInterval(m);
		});
		return (dire) => {
			get(minute);
			return dire();
		};
	}

	var thumbnailUrl = (videoId) => `https://i.ytimg.com/vi/${encodeURIComponent(videoId)}/mqdefault.jpg`;

	var root$28 =   from_tree([["img", {
		class: "ta-avatar",
		alt: "",
		loading: "lazy",
		decoding: "async"
	}]]);
	var root_1$21 =   from_tree([[
		"span",
		{
			class: "ta-avatar ta-avatar--lettre",
			"aria-hidden": "true"
		},
		" "
	]]);
	function Avatar($$anchor, $$props) {
		push($$props, true);
		let casse =   state(false);
		const T = [
			265,
			165,
			25,
			205,
			325,
			95,
			45
		];
		const teinte =   user_derived(() => T[[...$$props.nom].reduce((a, c) => a + c.charCodeAt(0), 0) % T.length]);
		var fragment = comment();
		var node = first_child(fragment);
		var consequent = ($$anchor) => {
			var img = root$28();
			let styles;
			template_effect(() => {
				set_attribute(img, "src", $$props.src);
				set_attribute(img, "width", $$props.taille);
				set_attribute(img, "height", $$props.taille);
				styles = set_style(img, "", styles, {
					width: `${$$props.taille ?? ""}px`,
					height: `${$$props.taille ?? ""}px`
				});
			});
			event("error", img, () => set(casse, true));
			replay_events(img);
			append($$anchor, img);
		};
		var alternate = ($$anchor) => {
			var span = root_1$21();
			let styles_1;
			var text = only_child(span, true);
			template_effect(($0) => {
				styles_1 = set_style(span, "", styles_1, {
					width: `${$$props.taille ?? ""}px`,
					height: `${$$props.taille ?? ""}px`,
					"font-size": `${$$props.taille / 2}px`,
					background: `hsl(${get(teinte) ?? ""} 45% 42%)`
				});
				set_text(text, $0);
			}, [() => $$props.nom.slice(0, 1).toUpperCase()]);
			append($$anchor, span);
		};
		if_block(node, ($$render) => {
			if ($$props.src && !get(casse)) $$render(consequent);
			else $$render(alternate, -1);
		});
		append($$anchor, fragment);
		pop();
	}

	var root$27 =   from_tree([[
		"a",
		{
			role: "menuitem",
			target: "_blank",
			rel: "noopener"
		},
		" "
	]]);
	var root_1$20 =   from_tree([[
		"button",
		{
			type: "button",
			role: "menuitem"
		},
		" "
	]]);
	var root_2$20 =   from_tree([["div", {
		class: "ta-menu-liste",
		role: "menu"
	}]]);
	var root_3$16 =   from_tree([[
		"div",
		{ class: "ta-menu" },
		[
			"button",
			{
				type: "button",
				"aria-haspopup": "menu"
			},
			,
		],
		" ",
		,
	]]);
	function Menu($$anchor, $$props) {
		push($$props, true);
		let grand = prop($$props, "grand", 3, false);
		let ouvert =   state(false);
		let hote;
		let liste =   state(void 0);
		let bouton;
		let place =   state("");
		function ouvrir() {
			set(ouvert, !get(ouvert));
			if (!get(ouvert)) return;
			const b = bouton.getBoundingClientRect();
			const haut = b.bottom + 8 + $$props.choix.length * 32 > innerHeight;
			set(place, `inset-inline-end:${Math.round(document.documentElement.clientWidth - b.right)}px;${haut ? `bottom:${Math.round(innerHeight - b.top + 5)}px` : `top:${Math.round(b.bottom + 5)}px`}`);
			requestAnimationFrame(() => get(liste)?.querySelector("a,button")?.focus());
		}
		function fermer(rendre = false) {
			if (!get(ouvert)) return;
			set(ouvert, false);
			if (rendre) bouton.focus();
		}
		user_effect(() => {
			if (!get(ouvert)) return;
			const a = new AbortController(), o = {
				signal: a.signal,
				capture: true
			};
			addEventListener("pointerdown", (e) => {
				if (!hote.contains(e.target)) fermer();
			}, o);
			addEventListener("resize", () => fermer(), o);
			document.addEventListener("scroll", () => fermer(), o);
			return () => a.abort();
		});
		function touche(e) {
			if (!get(ouvert)) return;
			if (e.key === "Escape") {
				e.stopPropagation();
				return fermer(true);
			}
			if (e.key === "Tab") return fermer(true);
			const tous = [...get(liste).querySelectorAll("a,button")];
			if (e.key === "Home" || e.key === "End") {
				e.preventDefault();
				return tous.at(e.key === "Home" ? 0 : -1)?.focus();
			}
			if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
			e.preventDefault();
			tous[(tous.indexOf(document.activeElement) + (e.key === "ArrowDown" ? 1 : -1) + tous.length) % tous.length]?.focus();
		}
		var div = root_3$16();
		var button = child(div);
		Icone(child(button), { nom: "points" });
		reset(button);
		bind_this(button, ($$value) => bouton = $$value, () => bouton);
		var node_1 = sibling(button, 2);
		var consequent_1 = ($$anchor) => {
			var div_1 = root_2$20();
			each(div_1, 21, () => $$props.choix, (c) => c.nom, ($$anchor, c) => {
				var fragment = comment();
				var node_2 = first_child(fragment);
				var consequent = ($$anchor) => {
					var a_1 = root$27();
					var text = only_child(a_1, true);
					template_effect(() => {
						set_attribute(a_1, "href", get(c).href);
						set_text(text, get(c).nom);
					});
					delegated("click", a_1, () => {
						get(c).faire();
						fermer();
					});
					append($$anchor, a_1);
				};
				var alternate = ($$anchor) => {
					var button_1 = root_1$20();
					var text_1 = only_child(button_1, true);
					template_effect(() => set_text(text_1, get(c).nom));
					delegated("click", button_1, () => {
						get(c).faire();
						fermer(true);
					});
					append($$anchor, button_1);
				};
				if_block(node_2, ($$render) => {
					if (get(c).href) $$render(consequent);
					else $$render(alternate, -1);
				});
				append($$anchor, fragment);
			});
			reset(div_1);
			bind_this(div_1, ($$value) => set(liste, $$value), () => get(liste));
			template_effect(() => set_style(div_1, get(place)));
			append($$anchor, div_1);
		};
		if_block(node_1, ($$render) => {
			if (get(ouvert)) $$render(consequent_1);
		});
		reset(div);
		bind_this(div, ($$value) => hote = $$value, () => hote);
		template_effect(() => {
			set_class(button, 1, clsx(["ta-rond", !grand() && "ta-rond--petit"]));
			set_attribute(button, "aria-label", $$props.nom);
			set_attribute(button, "aria-expanded", get(ouvert));
		});
		delegated("keydown", div, touche);
		delegated("click", button, ouvrir);
		append($$anchor, div);
		pop();
	}
	delegate(["keydown", "click"]);

	var root$26 =   from_tree([[
		"svg",
		{
			class: "ta-yt",
			width: "16",
			height: "11",
			viewBox: "0 0 16 11",
			"aria-hidden": "true"
		},
		["rect", {
			width: "16",
			height: "11",
			rx: "3",
			fill: "#f03"
		}],
		["path", {
			d: "M6.4 3.1v4.8l4.1-2.4z",
			fill: "#fff"
		}]
	]], 4);
	function Youtube($$anchor) {
		append($$anchor, root$26());
	}

	var root$25 =   from_tree([["img", {
		sizes: "380px",
		alt: "",
		loading: "lazy",
		decoding: "async"
	}]]);
	var root_1$19 =   from_tree([[
		"span",
		{ class: "ta-etiquette ta-etiquette--haut" },
		,
		" "
	]]);
	var root_2$19 =   from_tree([[
		"span",
		{ class: "ta-etiquette ta-etiquette--vue" },
		,
		" "
	]]);
	var root_3$15 =   from_tree([[
		"span",
		{ class: "ta-etiquette ta-etiquette--vue ta-etiquette--neuve" },
		" "
	]]);
	var root_4$14 =   from_tree([[
		"span",
		{ class: "ta-etiquette ta-etiquette--bas" },
		" "
	]]);
	var root_5$14 =   from_tree([[
		"span",
		{ class: "ta-avance" },
		["i"]
	]]);
	var root_6$12 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-plus-tard"
		},
		,
	]]);
	var root_7$12 =   from_tree([
		" ",
		[
			"mark",
			null,
			" "
		],
		" "
	], 1);
	var root_8$10 =   from_tree([[
		"span",
		{ class: "ta-avec" },
		" "
	]]);
	var root_9$9 =   from_tree([[
		"article",
		null,
		[
			"div",
			{ class: "ta-vue" },
			["span", { class: "ta-coin ta-coin--haut" }],
			["span", { class: "ta-coin ta-coin--bas" }],
			["span", { class: "ta-bord ta-bord--gauche" }],
			["span", { class: "ta-bord ta-bord--bas" }],
			" ",
			[
				"a",
				{
					class: "ta-image",
					tabindex: "-1",
					"aria-hidden": "true"
				},
				,
				" ",
				,
				" ",
				,
				" ",
				,
				" ",
				,
			],
			" ",
			,
		],
		" ",
		[
			"div",
			{ class: "ta-pied" },
			[
				"a",
				{ class: "ta-carte-avatar" },
				,
			],
			" ",
			[
				"div",
				{ class: "ta-texte" },
				[
					"a",
					{ class: "ta-carte-titre" },
					[
						"h4",
						null,
						,
					]
				],
				" ",
				[
					"p",
					null,
					[
						"a",
						null,
						" "
					],
					,
				],
				" ",
				[
					"p",
					null,
					,
					" "
				]
			],
			" ",
			,
		]
	]]);
	function Carte($$anchor, $$props) {
		push($$props, true);
		let pile = prop($$props, "pile", 3, false), vue = prop($$props, "vue", 3, false), neuve = prop($$props, "neuve", 3, false), menu = prop($$props, "menu", 19, () => []), niveau = prop($$props, "niveau", 3, 3);

		const href =   user_derived(() => adresse($$props.vers));
		const page =   user_derived(() => ({
			vue: "chaine",
			login: $$props.streamer.login
		}));
		const ouvrir = (e) => {
			$$props.avant?.();
			chemin.clic($$props.vers)(e);
		};
		const dit =   user_derived(() => vue() ? t(pile() ? "titreToutVu" : "titreVu", { titre: $$props.titre }) : $$props.avance === void 0 ? void 0 : t("titreCommence", {
			titre: $$props.titre,
			n: Math.round($$props.avance * 100)
		}));

		let simple =   state(false);
		const grande = (taille) => thumbnailUrl($$props.vignette).replace("mqdefault", taille);
		var article = root_9$9();
		var div = child(article);
		var a = sibling(child(div), 5);
		var node = child(a);
		var consequent = ($$anchor) => {
			var img = root$25();
			template_effect(($0, $1) => {
				set_attribute(img, "src", $0);
				set_attribute(img, "srcset", $1);
			}, [() => thumbnailUrl($$props.vignette), () => get(simple) ? void 0 : `${thumbnailUrl($$props.vignette)} 320w, ${grande("sddefault")} 640w`]);
			event("error", img, () => set(simple, true));
			replay_events(img);
			append($$anchor, img);
		};
		if_block(node, ($$render) => {
			if ($$props.vignette) $$render(consequent);
		});
		var node_1 = sibling(node, 2);
		var consequent_2 = ($$anchor) => {
			var span = root_1$19();
			var node_2 = child(span);
			var consequent_1 = ($$anchor) => {
				Icone($$anchor, {
					nom: "pile",
					taille: 14
				});
			};
			if_block(node_2, ($$render) => {
				if (pile()) $$render(consequent_1);
			});
			var text = sibling(node_2, 1, true);
			reset(span);
			template_effect(() => set_text(text, $$props.haut));
			append($$anchor, span);
		};
		if_block(node_1, ($$render) => {
			if ($$props.haut) $$render(consequent_2);
		});
		var node_3 = sibling(node_1, 2);
		var consequent_3 = ($$anchor) => {
			var span_1 = root_2$19();
			var node_4 = child(span_1);
			Icone(node_4, {
				nom: "coche",
				taille: 14
			});
			var text_1 = sibling(node_4, 1, true);
			reset(span_1);
			template_effect(($0) => set_text(text_1, $0), [() => t(pile() ? "toutVu" : "vue")]);
			append($$anchor, span_1);
		};
		var consequent_4 = ($$anchor) => {
			var span_2 = root_3$15();
			var text_2 = only_child(span_2, true);
			template_effect(($0) => set_text(text_2, $0), [() => t("nouveau")]);
			append($$anchor, span_2);
		};
		if_block(node_3, ($$render) => {
			if (vue()) $$render(consequent_3);
			else if (neuve()) $$render(consequent_4, 1);
		});
		var node_5 = sibling(node_3, 2);
		var consequent_5 = ($$anchor) => {
			var span_3 = root_4$14();
			var text_3 = only_child(span_3, true);
			template_effect(() => set_text(text_3, $$props.bas));
			append($$anchor, span_3);
		};
		if_block(node_5, ($$render) => {
			if ($$props.bas) $$render(consequent_5);
		});
		var node_6 = sibling(node_5, 2);
		var consequent_6 = ($$anchor) => {
			var span_4 = root_5$14();
			var i = child(span_4);
			let styles;
			reset(span_4);
			template_effect(() => styles = set_style(i, "", styles, { width: `${$$props.avance * 100}%` }));
			append($$anchor, span_4);
		};
		if_block(node_6, ($$render) => {
			if ($$props.avance !== void 0) $$render(consequent_6);
		});
		reset(a);
		var node_7 = sibling(a, 2);
		var consequent_7 = ($$anchor) => {
			var button = root_6$12();
			var node_8 = child(button);
			{
				let $0 =   user_derived(() => $$props.garde.oui ? "signetPlein" : "signet");
				Icone(node_8, { get nom() {
					return get($0);
				} });
			}
			reset(button);
			template_effect(($0, $1) => {
				set_attribute(button, "aria-pressed", $$props.garde.oui);
				set_attribute(button, "aria-label", $0);
				set_attribute(button, "title", $1);
			}, [() => t("plusTardDe", { titre: $$props.titre }), () => t($$props.garde.oui ? "plusTardOter" : "plusTard")]);
			delegated("click", button, function(...$$args) {
				$$props.garde.faire?.apply(this, $$args);
			});
			append($$anchor, button);
		};
		if_block(node_7, ($$render) => {
			if ($$props.garde) $$render(consequent_7);
		});
		reset(div);
		var div_1 = sibling(div, 2);
		var a_1 = child(div_1);
		var event_handler =   user_derived(() => chemin.clic(get(page)));
		Avatar(child(a_1), {
			get src() {
				return $$props.streamer.avatar;
			},
			get nom() {
				return $$props.streamer.nom;
			},
			taille: 40
		});
		reset(a_1);
		var div_2 = sibling(a_1, 2);
		var a_2 = child(div_2);
		var h4 = child(a_2);
		var node_10 = child(h4);
		var consequent_8 = ($$anchor) => {
			var fragment_1 = root_7$12();
			var text_4 = first_child(fragment_1, true);
			var mark = sibling(text_4);
			var text_5 = only_child(mark, true);
			var text_6 = sibling(mark, 1, true);
			template_effect(($0, $1, $2) => {
				set_text(text_4, $0);
				set_text(text_5, $1);
				set_text(text_6, $2);
			}, [
				() => $$props.titre.slice(0, $$props.marque[0]),
				() => $$props.titre.slice(...$$props.marque),
				() => $$props.titre.slice($$props.marque[1])
			]);
			append($$anchor, fragment_1);
		};
		var alternate = ($$anchor) => {
			var text_7 = text();
			template_effect(() => set_text(text_7, $$props.titre));
			append($$anchor, text_7);
		};
		if_block(node_10, ($$render) => {
			if ($$props.marque) $$render(consequent_8);
			else $$render(alternate, -1);
		});
		reset(h4);
		reset(a_2);
		var p = sibling(a_2, 2);
		var a_3 = child(p);
		var event_handler_1 =   user_derived(() => chemin.clic(get(page)));
		var text_8 = only_child(a_3, true);
		var node_11 = sibling(a_3);
		var consequent_9 = ($$anchor) => {
			var span_5 = root_8$10();
			var text_9 = only_child(span_5, true);
			template_effect(($0) => {
				set_attribute(span_5, "title", $$props.avec);
				set_text(text_9, $0);
			}, [() => t("avec", { noms: $$props.avec })]);
			append($$anchor, span_5);
		};
		if_block(node_11, ($$render) => {
			if ($$props.avec) $$render(consequent_9);
		});
		reset(p);
		var p_1 = sibling(p, 2);
		var node_12 = child(p_1);
		Youtube(node_12, {});
		var text_10 = sibling(node_12, 1, true);
		reset(p_1);
		reset(div_2);
		var node_13 = sibling(div_2, 2);
		var consequent_10 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("optionsPour", { titre: $$props.titre }));
				Menu($$anchor, {
					get choix() {
						return menu();
					},
					get nom() {
						return get($0);
					}
				});
			}
		};
		if_block(node_13, ($$render) => {
			if (menu().length) $$render(consequent_10);
		});
		reset(div_1);
		reset(article);
		template_effect(($0, $1, $2) => {
			set_class(article, 1, clsx(["ta-carte", vue() && "ta-carte--vue"]));
			set_attribute(a, "href", get(href));
			set_attribute(a_1, "href", $0);
			set_attribute(a_1, "aria-label", $1);
			set_attribute(a_2, "href", get(href));
			set_attribute(a_2, "aria-label", get(dit));
			set_attribute(h4, "title", $$props.titre);
			set_attribute(h4, "aria-level", niveau());
			set_attribute(a_3, "href", $2);
			set_text(text_8, $$props.streamer.nom);
			set_text(text_10, $$props.chaine);
		}, [
			() => adresse(get(page)),
			() => t("archivesDe", { nom: $$props.streamer.nom }),
			() => adresse(get(page))
		]);
		delegated("click", a, ouvrir);
		delegated("click", a_1, function(...$$args) {
			get(event_handler)?.apply(this, $$args);
		});
		delegated("click", a_2, ouvrir);
		delegated("click", a_3, function(...$$args) {
			get(event_handler_1)?.apply(this, $$args);
		});
		append($$anchor, article);
		pop();
	}
	delegate(["click"]);

	function CarteVideo($$anchor, $$props) {
		push($$props, true);
		let file = prop($$props, "file", 3, false), choix = prop($$props, "choix", 19, () => []);

		const fiche =   user_derived(() => ficheDe($$props.streamer, $$props.chaine, $$props.video, $$props.liste));
		const vue =   user_derived(() => vues.est($$props.video.id));
		const reprise =   user_derived(() => get(vue) ? void 0 : reprises.de($$props.video.id));
		{
			let $0 =   user_derived(() => ({
				...lectureDe(get(fiche)),
				file: file() || void 0
			}));
			let $1 =   user_derived(() => $$props.video.duree ? horloge($$props.video.duree) : void 0);
			let $2 =   user_derived(() => get(reprise) && $$props.video.duree ? Math.min(1, get(reprise).t / $$props.video.duree) : void 0);
			let $3 =   user_derived(() => ({
				oui: plusTard.a($$props.video.id),
				faire: () => plusTard.basculer(get(fiche))
			}));
			let $4 =   user_derived(() => [...choix(), ...menuCarte(get(fiche))]);
			Carte($$anchor, {
				get vers() {
					return get($0);
				},
				get titre() {
					return $$props.video.titre;
				},
				get vignette() {
					return $$props.video.id;
				},
				get streamer() {
					return $$props.streamer;
				},
				get chaine() {
					return $$props.chaine;
				},
				get haut() {
					return get($1);
				},
				get bas() {
					return $$props.bas;
				},
				get avec() {
					return $$props.avec;
				},
				get vue() {
					return get(vue);
				},
				get niveau() {
					return $$props.niveau;
				},
				get avance() {
					return get($2);
				},
				avant: () => ouvrirFiche(get(fiche)),
				get garde() {
					return get($3);
				},
				get menu() {
					return get($4);
				}
			});
		}
		pop();
	}

	var root$24 =   from_tree([[
		"div",
		{
			class: "ta-etagere",
			role: "group"
		},
		[
			"button",
			{
				type: "button",
				class: "ta-fleche ta-fleche--gauche"
			},
			,
		],
		" ",
		[
			"div",
			{ class: "ta-piste" },
			,
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-fleche ta-fleche--droite"
			},
			,
		]
	]]);
	function Etagere($$anchor, $$props) {
		push($$props, true);
		let piste;
		let debut =   state(true);
		let fin =   state(true);
		const voir = () => {
			set(debut, piste.scrollLeft < 4);
			set(fin, piste.scrollLeft + piste.clientWidth > piste.scrollWidth - 4);
		};
		const aller = (sens) => piste.scrollBy({
			left: sens * Math.max(300, Math.floor(piste.clientWidth / 300) * 300),
			behavior: "smooth"
		});
		user_effect(() => {
			const o = new ResizeObserver(voir);
			o.observe(piste);
			const m = new MutationObserver(() => {
				if (get(debut)) piste.scrollLeft = 0;
				voir();
			});
			m.observe(piste, { childList: true });
			return () => (o.disconnect(), m.disconnect());
		});
		var div = root$24();
		var button = child(div);
		Icone(child(button), { nom: "gauche" });
		reset(button);
		var div_1 = sibling(button, 2);
		snippet(child(div_1), () => $$props.children);
		reset(div_1);
		bind_this(div_1, ($$value) => piste = $$value, () => piste);
		var button_1 = sibling(div_1, 2);
		Icone(child(button_1), { nom: "droite" });
		reset(button_1);
		reset(div);
		template_effect(($0, $1) => {
			set_attribute(div, "aria-label", $$props.nom);
			set_attribute(button, "hidden", get(debut));
			set_attribute(button, "aria-label", $0);
			set_attribute(button_1, "hidden", get(fin));
			set_attribute(button_1, "aria-label", $1);
		}, [() => t("videosAvant"), () => t("videosApres")]);
		delegated("click", button, () => aller(-1));
		event("scroll", div_1, voir);
		delegated("click", button_1, () => aller(1));
		append($$anchor, div);
		pop();
	}
	delegate(["click"]);

	var root$23 =   from_tree([[
		"div",
		{
			class: "ta-fantome",
			"aria-hidden": "true"
		},
		["span"],
		["i"],
		["b"],
		["b"]
	]]);
	function Fantomes($$anchor, $$props) {
		var fragment = comment();
		each(first_child(fragment), 16, () => Array.from({ length: $$props.n }, (_, i) => i), (i) => i, ($$anchor, i) => {
			append($$anchor, root$23());
		});
		append($$anchor, fragment);
	}

	var root$22 =   from_tree([["span", {
		class: "ta-anneau",
		"aria-hidden": "true"
	}]]);
	var root_1$18 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]]);
	var root_2$18 =   from_tree([" ", ,], 1);
	var root_3$14 =   from_tree([[
		"p",
		{
			class: "ta-note ta-note--compte",
			role: "status"
		},
		,
		" ",
		[
			"span",
			null,
			,
		]
	]]);
	var root_4$13 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_5$13 =   from_tree([
		,
		,
		" ",
		,
	], 1);
	function LigneFonds($$anchor, $$props) {
		push($$props, true);

		const attend =   user_derived(() => !fonds.rayons.length && (releve.tot || releve.etat === "cours" || releve.etat === "attente"));
		const encore = () => {
			fonds.reprendre();
			$$props.reprendre?.();
		};
		var fragment = root_5$13();
		var node = first_child(fragment);
		var consequent_4 = ($$anchor) => {
			var p = root_3$14();
			var node_1 = child(p);
			var consequent = ($$anchor) => {
				append($$anchor, root$22());
			};
			if_block(node_1, ($$render) => {
				if (get(attend) || fonds.creuse) $$render(consequent);
			});
			var span_1 = sibling(node_1, 2);
			var node_2 = child(span_1);
			var consequent_1 = ($$anchor) => {
				var text$3 = text();
				template_effect(($0) => set_text(text$3, $0), [() => t("lectureListe")]);
				append($$anchor, text$3);
			};
			var consequent_2 = ($$anchor) => {
				append($$anchor, text("\xA0"));
			};
			var alternate = ($$anchor) => {
				var fragment_2 = root_2$18();
				var text_2 = first_child(fragment_2, true);
				var node_3 = sibling(text_2);
				var consequent_3 = ($$anchor) => {
					var button = root_1$18();
					var text_3 = only_child(button, true);
					template_effect(($0, $1) => {
						set_attribute(button, "title", $0);
						button.disabled = fonds.creuse;
						set_text(text_3, $1);
					}, [() => t("fondsLoinAide"), () => t("fondsLoin")]);
					delegated("click", button, () => void fonds.approfondir());
					append($$anchor, button);
				};
				if_block(node_3, ($$render) => {
					if (fonds.plusLoin) $$render(consequent_3);
				});
				template_effect(($0) => set_text(text_2, $0), [() => t("fondsCompte", { n: fonds.rayons.length })]);
				append($$anchor, fragment_2);
			};
			if_block(node_2, ($$render) => {
				if (get(attend)) $$render(consequent_1);
				else if (fonds.occupe) $$render(consequent_2, 1);
				else $$render(alternate, -1);
			});
			reset(span_1);
			reset(p);
			append($$anchor, p);
		};
		if_block(node, ($$render) => {
			if (get(attend) || fonds.occupe || fonds.rayons.length) $$render(consequent_4);
		});
		var node_4 = sibling(node, 2);
		var consequent_5 = ($$anchor) => {
			var p_1 = root_4$13();
			var node_5 = child(p_1);
			Icone(node_5, { nom: "note" });
			var span_2 = sibling(node_5);
			var text_4 = child(span_2);
			var button_1 = sibling(text_4);
			var text_5 = only_child(button_1, true);
			reset(span_2);
			reset(p_1);
			template_effect(($0, $1) => {
				set_text(text_4, `${$0 ?? ""} `);
				set_text(text_5, $1);
			}, [() => fonds.muettes.length ? t("muettes", {
				n: fonds.muettes.length,
				noms: fonds.muettes.slice(0, 5).map((x) => x.nom).join(", ") + (fonds.muettes.length > 5 ? "…" : "")
			}) : panne(fonds.panne), () => t("retry")]);
			delegated("click", button_1, encore);
			append($$anchor, p_1);
		};
		if_block(node_4, ($$render) => {
			if (fonds.panne && !fonds.occupe) $$render(consequent_5);
		});
		append($$anchor, fragment);
		pop();
	}
	delegate(["click"]);

	var root$21 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_1$17 =   from_tree([[
		"div",
		{ class: "ta-vide-gestes" },
		,
	]]);
	var root_2$17 =   from_tree([[
		"div",
		{ class: "ta-vide" },
		[
			"h2",
			null,
			" "
		],
		" ",
		,
		" ",
		,
	]]);
	function Vide($$anchor, $$props) {
		var div = root_2$17();
		var h2 = child(div);
		var text = only_child(h2, true);
		var node = sibling(h2, 2);
		var consequent = ($$anchor) => {
			var p = root$21();
			var text_1 = only_child(p, true);
			template_effect(() => set_text(text_1, $$props.texte));
			append($$anchor, p);
		};
		if_block(node, ($$render) => {
			if ($$props.texte) $$render(consequent);
		});
		var node_1 = sibling(node, 2);
		var consequent_1 = ($$anchor) => {
			var div_1 = root_1$17();
			snippet(child(div_1), () => $$props.children);
			reset(div_1);
			append($$anchor, div_1);
		};
		if_block(node_1, ($$render) => {
			if ($$props.children) $$render(consequent_1);
		});
		reset(div);
		template_effect(() => set_text(text, $$props.titre));
		append($$anchor, div);
	}

	var root$20 =   from_tree([[
		"section",
		{ class: "ta-decouverte ta-manques" },
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				" "
			],
			[
				"p",
				null,
				" "
			]
		],
		" ",
		,
	]]);
	function VosManques($$anchor, $$props) {
		push($$props, true);
		var fragment = comment();
		var node = first_child(fragment);
		var consequent = ($$anchor) => {
			var section = root$20();
			var div = child(section);
			var h2 = child(div);
			var text = only_child(h2, true);
			var text_1 = only_child(sibling(h2), true);
			reset(div);
			var node_1 = sibling(div, 2);
			{
				let $0 =   user_derived(() => t("livesManques"));
				Etagere(node_1, {
					get nom() {
						return get($0);
					},
					children: ($$anchor, $$slotProps) => {
						var fragment_1 = comment();
						each(first_child(fragment_1), 17, () => $$props.lives, (m) => m.id, ($$anchor, m) => {
							{
								let $0 =   user_derived(() => streamerDe(get(m)));
								let $1 =   user_derived(() => t("liveDu", { jour: jourDit(get(m).jour) }));
								let $2 =   user_derived(() => [{
									nom: t("manqueOter"),
									faire: () => manques.oter(get(m).id)
								}]);
								CarteVideo($$anchor, {
									get streamer() {
										return get($0);
									},
									get chaine() {
										return get(m).chaine;
									},
									get video() {
										return get(m);
									},
									get liste() {
										return get(m).liste;
									},
									get bas() {
										return get($1);
									},
									niveau: 3,
									get choix() {
										return get($2);
									}
								});
							}
						});
						append($$anchor, fragment_1);
					},
					$$slots: { default: true }
				});
			}
			reset(section);
			template_effect(($0, $1) => {
				set_text(text, $0);
				set_text(text_1, $1);
			}, [() => t("livesManques"), () => t("livesManquesTexte")]);
			append($$anchor, section);
		};
		if_block(node, ($$render) => {
			if ($$props.lives.length) $$render(consequent);
		});
		append($$anchor, fragment);
		pop();
	}

	var root$19 =   from_tree([[
		"div",
		{ class: "ta-piste" },
		,
	]]);
	var root_1$16 =   from_tree([[
		"div",
		{ class: "ta-annee" },
		[
			"h3",
			null,
			" "
		],
		" ",
		,
	]]);
	var root_2$16 =   from_tree([[
		"p",
		{ class: "ta-note" },
		" "
	]]);
	var root_3$13 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-lien ta-plus-loin"
		},
		" "
	]]);
	var root_4$12 =   from_tree([
		,
		,
		" ",
		,
	], 1);
	var root_5$12 =   from_tree([[
		"button",
		{ type: "button" },
		" ",
		[
			"small",
			null,
			" "
		]
	]]);
	var root_6$11 =   from_tree([[
		"div",
		{
			class: "ta-paires",
			role: "group"
		},
		[
			"button",
			{ type: "button" },
			" "
		],
		" ",
		,
	]]);
	var root_7$11 =   from_tree([[
		"p",
		{ class: "ta-note" },
		" "
	]]);
	var root_8$9 =   from_tree([["div", { class: "ta-sonde" }]]);
	var root_9$8 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton ta-bouton--fort"
		},
		" "
	]]);
	var root_10$7 =   from_tree([
		,
		,
		" ",
		,
		" ",
		[
			"section",
			{ class: "ta-decouverte ta-ce-jour" },
			[
				"div",
				{ class: "ta-etagere-tete" },
				[
					"h2",
					null,
					" "
				],
				[
					"p",
					null,
					" "
				]
			],
			" ",
			,
			" ",
			,
		],
		" ",
		[
			"section",
			{ class: "ta-decouverte" },
			[
				"div",
				{ class: "ta-etagere-tete" },
				[
					"h2",
					null,
					" "
				],
				[
					"p",
					null,
					,
					" "
				]
			],
			" ",
			,
			" ",
			[
				"div",
				{ class: "ta-grille" },
				,
				" ",
				,
			],
			" ",
			,
			" ",
			,
		],
		" ",
		,
	], 1);
	function Decouvrir($$anchor, $$props) {
		push($$props, true);
		let filtre = prop($$props, "filtre", 15);
		const PAGE = 12;
		const aLHeure = vieillir();
		user_effect(() => {
			fonds.tour;
			untrack(() => {
				fonds.voir();
				ceJour.voir(2);
			});
		});
		user_effect(() => {
			const m = setInterval(() => {
				releve.veiller();
				if (!fonds.occupe) fonds.voir();
			}, 2e3);
			return () => clearInterval(m);
		});
		user_effect(() => {
			fonds.rayons, fonds.occupe;
			untrack(() => ceJour.avancer());
		});
		const cherche =   user_derived(() => normalize(filtre()).trim());
		const garde = (c) => temps.tient(c.video) && (!get(cherche) || [
			c.video.titre,
			c.rayon.streamer.nom,
			c.rayon.login
		].some((x) => normalize(x).includes(get(cherche))));
		const annees =   user_derived(() => ceJour.annees.map((a) => ({
			...a,
			souvenirs: a.souvenirs.filter((s) => garde(s))
		})));
		const lives =   user_derived(() => manques.siens.filter((m) => temps.tient(m) && (!get(cherche) || [
			m.titre,
			m.direct ?? "",
			m.nom,
			m.login
		].some((x) => normalize(x).includes(get(cherche))))));
		const cherchent =   user_derived(() => ceJour.annees.some((a) => a.cherche));
		let noms =   state(  new Map());
		const lus =   user_derived(() => new Map(fonds.rayons.map((r) => [r.login, r.streamer.nom])));
		const nom = (login) => get(lus).get(login) ?? get(noms).get(login) ?? login;
		const tous =   user_derived(() => duos(fonds.rayons, suivies().map((login) => ({
			login,
			nom: nom(login)
		}))));
		user_effect(() => {
			const manque = [...new Set(get(tous).flatMap((d) => d.avec))].filter((l) => !get(lus).has(l) && !untrack(() => get(noms)).has(l));
			if (manque.length) streamers(manque).then((m) => {
				set(noms, new Map([...get(noms), ...manque.map((l) => [l, m.get(l)?.nom ?? l])]));
			}, () => {});
		});
		const cle = (a, b) => [a, b].sort().join(" ");
		const clesDe = (d) => d.avec.map((b) => cle(d.rayon.login, b));
		const dit = (k) => k.split(" ").map(nom).join(" + ");
		let paire =   state("");
		let page =   state(PAGE);

		const paires =   user_derived(() => {
			const n =   new Map();
			for (const k of get(tous).filter((d) => temps.tient(d.video)).flatMap(clesDe)) n.set(k, (n.get(k) ?? 0) + 1);
			return [...n].map(([k, x]) => ({
				k,
				n: x,
				nom: dit(k)
			})).filter((x) => x.k === get(paire) || !get(cherche) || normalize(x.nom).includes(get(cherche))).sort((a, b) => b.n - a.n || compare(a.nom, b.nom));
		});
		const montres =   user_derived(() => get(tous).filter((d) => (!get(paire) || clesDe(d).includes(get(paire))) && garde(d)));
		const plus = () => {
			if (get(montres).length > get(page)) set(page, get(page) + PAGE);
			else ceJour.elargir();
		};
		const vide =   user_derived(() => !get(lives).length && !get(montres).length && !get(annees).some((a) => a.souvenirs.length));

		function prononce() {
			const mot = filtre().trim();
			if (!mot) return;
			const l = [...(get(vide) ? ceJour.annees : get(annees)).flatMap((a) => a.souvenirs), ...get(vide) ? get(tous) : get(montres)];
			const videos = [...new Map(l.map((c) => [c.video.id, {
				login: c.rayon.login,
				video: c.video
			}])).values()];
			fouillerPlusieurs({
				titre: t("decouvrir"),
				videos: () => videos
			}, mot);
			if (get(vide)) filtre("");
		}
		var $$exports = { prononce };
		var fragment = root_10$7();
		var node = first_child(fragment);
		VosManques(node, { get lives() {
			return get(lives);
		} });
		var node_1 = sibling(node, 2);
		LigneFonds(node_1, { reprendre: () => ceJour.reprendre() });
		var section = sibling(node_1, 2);
		var div = child(section);
		var h2 = child(div);
		var text$2 = only_child(h2, true);
		var text_1 = only_child(sibling(h2), true);
		reset(div);
		var node_2 = sibling(div, 2);
		each(node_2, 17, () => get(annees), (a) => a.n, ($$anchor, a) => {
			var fragment_1 = comment();
			var node_3 = first_child(fragment_1);
			var consequent_1 = ($$anchor) => {
				var div_1 = root_1$16();
				var h3 = child(div_1);
				var text_2 = only_child(h3, true);
				var node_4 = sibling(h3, 2);
				var consequent = ($$anchor) => {
					{
						let $0 =   user_derived(() => t("ceJour"));
						let $1 =   user_derived(() => ilYAAns(get(a).n));
						Etagere($$anchor, {
							get nom() {
								return `${get($0) ?? ""}, ${get($1) ?? ""}`;
							},
							children: ($$anchor, $$slotProps) => {
								var fragment_3 = comment();
								each(first_child(fragment_3), 17, () => get(a).souvenirs, (s) => s.video.id, ($$anchor, s) => {
									{
										let $0 =   user_derived(() => dateDite(get(s).jour));
										CarteVideo($$anchor, {
											get streamer() {
												return get(s).rayon.streamer;
											},
											get chaine() {
												return get(s).rayon.chaine;
											},
											get video() {
												return get(s).video;
											},
											get liste() {
												return get(s).liste;
											},
											get bas() {
												return get($0);
											},
											niveau: 4
										});
									}
								});
								append($$anchor, fragment_3);
							},
							$$slots: { default: true }
						});
					}
				};
				var alternate = ($$anchor) => {
					var div_2 = root$19();
					Fantomes(child(div_2), { n: 4 });
					reset(div_2);
					append($$anchor, div_2);
				};
				if_block(node_4, ($$render) => {
					if (get(a).souvenirs.length) $$render(consequent);
					else $$render(alternate, -1);
				});
				reset(div_1);
				template_effect(($0) => {
					set_attribute(div_1, "aria-busy", get(a).cherche);
					set_text(text_2, $0);
				}, [() => ilYAAns(get(a).n)]);
				append($$anchor, div_1);
			};
			if_block(node_3, ($$render) => {
				if (get(a).souvenirs.length || get(a).cherche && !get(cherche)) $$render(consequent_1);
			});
			append($$anchor, fragment_1);
		});
		var node_7 = sibling(node_2, 2);
		var consequent_4 = ($$anchor) => {
			var fragment_5 = root_4$12();
			var node_8 = first_child(fragment_5);
			var consequent_2 = ($$anchor) => {
				var p_1 = root_2$16();
				var text_3 = only_child(p_1, true);
				template_effect(($0) => set_text(text_3, $0), [() => t("jourRien")]);
				append($$anchor, p_1);
			};
			var d_1 =   user_derived(() => !ceJour.annees.some((a) => a.souvenirs.length));
			if_block(node_8, ($$render) => {
				if (get(d_1)) $$render(consequent_2);
			});
			var node_9 = sibling(node_8, 2);
			var consequent_3 = ($$anchor) => {
				var button = root_3$13();
				var text_4 = only_child(button, true);
				template_effect(($0) => set_text(text_4, $0), [() => t("jourPlus")]);
				delegated("click", button, () => ceJour.voir(ceJour.annees.length + 2));
				append($$anchor, button);
			};
			if_block(node_9, ($$render) => {
				if (ceJour.annees.length < 10) $$render(consequent_3);
			});
			append($$anchor, fragment_5);
		};
		if_block(node_7, ($$render) => {
			if (!get(cherche) && !get(cherchent) && fonds.rayons.length) $$render(consequent_4);
		});
		reset(section);
		var section_1 = sibling(section, 2);
		var div_3 = child(section_1);
		var h2_1 = child(div_3);
		var text_5 = only_child(h2_1, true);
		var p_2 = sibling(h2_1);
		var node_10 = child(p_2);
		var consequent_5 = ($$anchor) => {
			var text_6 = text();
			template_effect(($0) => set_text(text_6, `${$0 ?? ""} · `), [() => t("duosN", { n: get(paires).length })]);
			append($$anchor, text_6);
		};
		if_block(node_10, ($$render) => {
			if (get(paires).length) $$render(consequent_5);
		});
		var text_7 = sibling(node_10, 1, true);
		reset(p_2);
		reset(div_3);
		var node_11 = sibling(div_3, 2);
		var consequent_6 = ($$anchor) => {
			var div_4 = root_6$11();
			var button_1 = child(div_4);
			var text_8 = only_child(button_1, true);
			each(sibling(button_1, 2), 17, () => get(paires), (x) => x.k, ($$anchor, x) => {
				var button_2 = root_5$12();
				var text_9 = child(button_2);
				var text_10 = only_child(sibling(text_9), true);
				reset(button_2);
				template_effect(() => {
					set_attribute(button_2, "aria-pressed", get(paire) === get(x).k);
					set_text(text_9, `${get(x).nom ?? ""} `);
					set_text(text_10, get(x).n);
				});
				delegated("click", button_2, () => {
					set(paire, get(paire) === get(x).k ? "" : get(x).k, true);
					set(page, PAGE);
				});
				append($$anchor, button_2);
			});
			reset(div_4);
			template_effect(($0, $1) => {
				set_attribute(div_4, "aria-label", $0);
				set_attribute(button_1, "aria-pressed", !get(paire));
				set_text(text_8, $1);
			}, [() => t("duos"), () => t("duosTous")]);
			delegated("click", button_1, () => {
				set(paire, "");
				set(page, PAGE);
			});
			append($$anchor, div_4);
		};
		if_block(node_11, ($$render) => {
			if (get(paires).length) $$render(consequent_6);
		});
		var div_5 = sibling(node_11, 2);
		var node_13 = child(div_5);
		each(node_13, 17, () => get(montres).slice(0, get(page)), (d) => d.video.id, ($$anchor, d) => {
			{
				let $0 =   user_derived(() => enumerer(get(d).avec.map(nom)));
				let $1 =   user_derived(() => aLHeure(() => quandVideo(get(d).video)));
				CarteVideo($$anchor, {
					get streamer() {
						return get(d).rayon.streamer;
					},
					get chaine() {
						return get(d).rayon.chaine;
					},
					get video() {
						return get(d).video;
					},
					get liste() {
						return get(d).liste;
					},
					get avec() {
						return get($0);
					},
					get bas() {
						return get($1);
					}
				});
			}
		});
		var node_14 = sibling(node_13, 2);
		var consequent_7 = ($$anchor) => {
			Fantomes($$anchor, { n: 3 });
		};
		if_block(node_14, ($$render) => {
			if (fonds.occupe && !get(montres).length && !get(cherche)) $$render(consequent_7);
		});
		reset(div_5);
		var node_15 = sibling(div_5, 2);
		var consequent_8 = ($$anchor) => {
			var p_3 = root_7$11();
			var text_11 = only_child(p_3, true);
			template_effect(($0) => set_text(text_11, $0), [() => t("duosRien")]);
			append($$anchor, p_3);
		};
		if_block(node_15, ($$render) => {
			if (!get(montres).length && !fonds.occupe && !get(cherche) && fonds.rayons.length) $$render(consequent_8);
		});
		var node_16 = sibling(node_15, 2);
		var consequent_9 = ($$anchor) => {
			var fragment_9 = comment();
			key(first_child(fragment_9), () => `${get(page)} ${fonds.rayons.length} ${get(cherchent)}`, ($$anchor) => {
				var div_6 = root_8$9();
				attach(div_6, () => enVue(plus));
				append($$anchor, div_6);
			});
			append($$anchor, fragment_9);
		};
		if_block(node_16, ($$render) => {
			if (!get(cherche) || get(montres).length > get(page)) $$render(consequent_9);
		});
		reset(section_1);
		var node_18 = sibling(section_1, 2);
		var consequent_10 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("videVideos"));
				let $1 =   user_derived(() => t("videTexte"));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					get texte() {
						return get($1);
					},
					children: ($$anchor, $$slotProps) => {
						var button_3 = root_9$8();
						var text_12 = only_child(button_3, true);
						template_effect(($0) => set_text(text_12, $0), [() => t("chercherMot")]);
						delegated("click", button_3, prononce);
						append($$anchor, button_3);
					},
					$$slots: { default: true }
				});
			}
		};
		if_block(node_18, ($$render) => {
			if (get(vide) && get(cherche) && !get(cherchent) && !fonds.occupe) $$render(consequent_10);
		});
		template_effect(($0, $1, $2, $3) => {
			set_text(text$2, $0);
			set_text(text_1, $1);
			set_text(text_5, $2);
			set_text(text_7, $3);
			set_attribute(div_5, "aria-busy", fonds.occupe);
		}, [
			() => t("ceJour"),
			() => t("ceJourTexte", { jour: jourDit(Date.now()) }),
			() => t("duos"),
			() => t("duosTexte")
		]);
		append($$anchor, fragment);
		return pop($$exports);
	}
	delegate(["click"]);

	var BOUFFEE = 400, VISE = 700, PATIENCE = 4e3;
	var Pose = class {
		#vu =   state();
		get vu() {
			return get(this.#vu);
		}
		set vu(value) {
			set(this.#vu, value);
		}
		poseLe = -1e400;
		viseLe = -1e400;
		attendLe = 0;
		constructor(debut) {
			this.vu = debut;
		}

		viser = () => {
			this.viseLe = performance.now();
		};

		poser(neuf, deplace, bouffee = BOUFFEE) {
			let minuteur;
			const essayer = () => {
				const t = performance.now();
				if (deplace(this.vu, neuf)) {
					this.attendLe ||= t;
					const reste = Math.max(this.poseLe + bouffee, Math.min(this.viseLe + VISE, this.attendLe + PATIENCE)) - t;
					if (reste > 0) {
						minuteur = setTimeout(essayer, reste);
						return;
					}
				}
				this.attendLe = 0;
				this.poseLe = t;
				this.vu = neuf;
			};
			essayer();
			return () => clearTimeout(minuteur);
		}
	};

	var root$18 =   from_tree([[
		"a",
		null,
		" "
	]]);
	var root_1$15 =   from_tree([[
		"a",
		null,
		" "
	]]);
	var root_2$15 =   from_tree([[
		"section",
		{ class: "ta-rayon ta-reprendre" },
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				,
			],
			,
		],
		" ",
		,
	]]);
	function AReprendre($$anchor, $$props) {
		push($$props, true);
		let ailleurs = prop(
			$$props,
			"ailleurs",
			3,
			false

		);
		const vers = lien({
			vue: "archives",
			onglet: "liste"
		});
		var section = root_2$15();
		var div = child(section);
		var h2 = child(div);
		var node = child(h2);
		var consequent = ($$anchor) => {
			var a = root$18();
			attribute_effect(a, () => ({ ...vers }));
			var text = only_child(a, true);
			template_effect(($0) => set_text(text, $0), [() => t("aReprendre")]);
			append($$anchor, a);
		};
		var alternate = ($$anchor) => {
			var text_1 = text();
			template_effect(($0) => set_text(text_1, $0), [() => t("aReprendre")]);
			append($$anchor, text_1);
		};
		if_block(node, ($$render) => {
			if (ailleurs()) $$render(consequent);
			else $$render(alternate, -1);
		});
		reset(h2);
		var node_1 = sibling(h2);
		var consequent_1 = ($$anchor) => {
			var a_1 = root_1$15();
			attribute_effect(a_1, () => ({
				class: "ta-lien ta-tout-lire",
				...vers
			}));
			var text_2 = only_child(a_1, true);
			template_effect(($0) => set_text(text_2, $0), [() => t("maListe")]);
			append($$anchor, a_1);
		};
		if_block(node_1, ($$render) => {
			if (ailleurs()) $$render(consequent_1);
		});
		reset(div);
		var node_2 = sibling(div, 2);
		{
			let $0 =   user_derived(() => t("aReprendre"));
			Etagere(node_2, {
				get nom() {
					return get($0);
				},
				children: ($$anchor, $$slotProps) => {
					var fragment_1 = comment();
					each(first_child(fragment_1), 17, () => $$props.fiches, (f) => f.id, ($$anchor, f) => {
						{
							let $0 =   user_derived(() => streamerDe(get(f)));
							let $1 =   user_derived(() => get(f).duree ? t("reste", { duree: horloge(get(f).duree - get(f).t) }) : void 0);
							let $2 =   user_derived(() => [{
								nom: t("repriseOter"),
								faire: () => reprises.oter(get(f).id)
							}]);
							CarteVideo($$anchor, {
								get streamer() {
									return get($0);
								},
								get chaine() {
									return get(f).chaine;
								},
								get video() {
									return get(f);
								},
								get liste() {
									return get(f).liste;
								},
								get bas() {
									return get($1);
								},
								get choix() {
									return get($2);
								}
							});
						}
					});
					append($$anchor, fragment_1);
				},
				$$slots: { default: true }
			});
		}
		reset(section);
		append($$anchor, section);
		pop();
	}

	var root$17 =   from_tree([[
		"p",
		{
			class: "ta-note ta-note--compte",
			role: "status"
		},
		["span", {
			class: "ta-anneau",
			"aria-hidden": "true"
		}],
		[
			"span",
			null,
			" "
		]
	]]);
	var root_1$14 =   from_tree([[
		"span",
		{
			class: "tse-deco tse-lueur-deco",
			"aria-hidden": "true"
		},
		["span"],
		["span"],
		["span"],
		["span"]
	]]);
	var root_2$14 =   from_tree([[
		"span",
		{
			class: "tse-deco tse-sub-deco",
			"aria-hidden": "true"
		},
		[
			"span",
			{ class: "tse-sub-deco__souffle" },
			["span"],
			["span"]
		],
		[
			"span",
			{ class: "tse-sub-deco__anneau" },
			["span"]
		]
	]]);
	var root_3$12 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_4$11 =   from_tree([[
		"div",
		{ class: "ta-etagere-tete ta-etagere-tete--qui" },
		[
			"h2",
			null,
			[
				"a",
				null,
				[
					"span",
					null,
					,
					" ",
					,
				],
				[
					"span",
					{ class: "ta-nom" },
					" "
				]
			]
		],
		" ",
		,
		" ",
		[
			"a",
			null,
			" "
		]
	]]);
	var root_5$11 =   from_tree([[
		"div",
		{
			class: "ta-etagere-tete ta-fantome-tete",
			"aria-hidden": "true"
		},
		["span"]
	]]);
	var root_6$10 =   from_tree([[
		"div",
		{ class: "ta-piste" },
		,
	]]);
	var root_7$10 =   from_tree([[
		"section",
		null,
		,
		" ",
		,
		" ",
		,
	]]);
	var root_8$8 =   from_tree([[
		"section",
		{
			class: "ta-rayon",
			"aria-hidden": "true"
		},
		[
			"div",
			{ class: "ta-etagere-tete ta-fantome-tete" },
			["span"]
		],
		[
			"div",
			{ class: "ta-piste" },
			,
		]
	]]);
	var root_9$7 =   from_tree([["div", { class: "ta-sonde" }]]);
	var root_10$6 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_11$4 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton ta-bouton--fort"
		},
		" "
	]]);
	var root_12$4 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_13$4 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_14$3 =   from_tree([[
		"a",
		null,
		" "
	]]);
	var root_15$3 =   from_tree([
		,
		,
		" ",
		,
		" ",
		[
			"div",
			{
				class: "ta-favoris",
				role: "presentation"
			},
			,
			" ",
			,
		],
		" ",
		,
		" ",
		,
		" ",
		,
	], 1);
	function Favoris($$anchor, $$props) {
		push($$props, true);
		let filtre = prop($$props, "filtre", 15);
		user_effect(() => {
			const t = $$props.tri;
			untrack(() => favoris.trier(t));
		});
		user_effect(() => {
			favoris.tour;
			untrack(() => favoris.voir(6));
		});
		user_effect(() => {
			const voir = () => untrack(() => {
				releve.veiller();
				favoris.avancer();
			});
			voir();
			const m = setInterval(voir, 1e3);
			return () => clearInterval(m);
		});
		const aLHeure = vieillir();
		const pose = new Pose(untrack(() => favoris.etageres));
		user_effect(() => {
			const neuves = favoris.etageres;
			return untrack(() => pose.poser(neuves, (avant, apres) => !!apres.length && avant.some((x, i) => x.login !== apres[i]?.login)));
		});
		const cherche =   user_derived(() => normalize(filtre()).trim());
		const garde = (mot, ...textes) => textes.some((x) => normalize(x).includes(mot));

		const gardees = (mot, toutes) => !mot && !temps.minutes ? toutes : toutes.flatMap((x) => {
			if (!x.videos) return [];
			const toute = !mot || garde(mot, x.streamer.nom, x.login);
			const videos = x.videos.filter((v) => (toute || garde(mot, v.titre)) && temps.tient(v));
			return videos.length ? [{
				...x,
				videos
			}] : [];
		});
		const commencees =   user_derived(() => reprises.liste.filter((f) => temps.tient(f) && (!get(cherche) || garde(get(cherche), f.titre, f.nom, f.login))));

		const phase = (login) => [...login].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 9973, 0) % 12;
		const rayons =   user_derived(() => gardees(get(cherche), pose.vu));
		const vide =   user_derived(() => !get(rayons).length);
		const attendListe =   user_derived(() => releve.etat === "cours" || releve.etat === "attente");

		const attente =   user_derived(() => !favoris.connues && (releve.tot || get(attendListe)));

		function prononce() {
			const mot = filtre().trim();
			if (!mot) return;
			const parmi = get(vide) ? "" : get(cherche);
			fouillerPlusieurs({
				get titre() {
					return parmi ? t("dernieresMot", { mot }) : t("favoris");
				},
				videos: () => gardees(parmi, favoris.etageres).flatMap((x) => (x.videos ?? []).map((video) => ({
					login: x.login,
					video
				}))),
				remplit: () => favoris.occupe
			}, mot);
			if (get(vide)) filtre("");
		}
		var $$exports = { prononce };
		var fragment = root_15$3();
		var node = first_child(fragment);
		var consequent = ($$anchor) => {
			var p = root$17();
			var text = only_child(sibling(child(p)), true);
			reset(p);
			template_effect(($0) => set_text(text, $0), [() => t("lectureListe")]);
			append($$anchor, p);
		};
		if_block(node, ($$render) => {
			if (get(vide) && get(attente)) $$render(consequent);
		});
		var node_1 = sibling(node, 2);
		var consequent_1 = ($$anchor) => {
			AReprendre($$anchor, {
				get fiches() {
					return get(commencees);
				},
				ailleurs: true
			});
		};
		if_block(node_1, ($$render) => {
			if (get(commencees).length) $$render(consequent_1);
		});
		var div = sibling(node_1, 2);
		var node_2 = child(div);
		each(node_2, 17, () => get(rayons), (x) => x.login, ($$anchor, x) => {
			const or =   user_derived(() => get(x).abonne && !!get(x).streamer);
			var section = root_7$10();
			let styles;
			var node_3 = child(section);
			var consequent_2 = ($$anchor) => {
				append($$anchor, root_1$14());
			};
			if_block(node_3, ($$render) => {
				if (get(or)) $$render(consequent_2);
			});
			var node_4 = sibling(node_3, 2);
			var consequent_5 = ($$anchor) => {
				var div_1 = root_4$11();
				var h2 = child(div_1);
				var a = child(h2);
				attribute_effect(a, ($0, $1) => ({
					...$0,
					title: $1
				}), [() => lien({
					vue: "chaine",
					login: get(x).login
				}), () => get(x).abonne ? t("abonne") : void 0]);
				var span_2 = child(a);
				var node_5 = child(span_2);
				Avatar(node_5, {
					get src() {
						return get(x).streamer.avatar;
					},
					get nom() {
						return get(x).streamer.nom;
					},
					taille: 30
				});
				var node_6 = sibling(node_5, 2);
				var consequent_3 = ($$anchor) => {
					append($$anchor, root_2$14());
				};
				if_block(node_6, ($$render) => {
					if (get(x).abonne) $$render(consequent_3);
				});
				reset(span_2);
				var text_1 = only_child(sibling(span_2), true);
				reset(a);
				reset(h2);
				var node_7 = sibling(h2, 2);
				var consequent_4 = ($$anchor) => {
					var p_1 = root_3$12();
					var text_2 = only_child(p_1, true);
					template_effect(($0) => set_text(text_2, $0), [() => aLHeure(() => t("derniereTete", { quand: quandVideo(get(x).videos[0]) }))]);
					append($$anchor, p_1);
				};
				if_block(node_7, ($$render) => {
					if (get(x).videos) $$render(consequent_4);
				});
				var a_1 = sibling(node_7, 2);
				attribute_effect(a_1, ($0) => ({
					class: "ta-lien ta-tout-lire",
					...$0
				}), [() => lien({
					vue: "chaine",
					login: get(x).login
				})]);
				var text_3 = only_child(a_1, true);
				reset(div_1);
				template_effect(($0) => {
					set_class(span_2, 1, clsx(["ta-qui-avatar", get(x).abonne && "tse-sub-avatar"]));
					set_text(text_1, get(x).streamer.nom);
					set_text(text_3, $0);
				}, [() => t("archivesDe", { nom: get(x).streamer.nom })]);
				append($$anchor, div_1);
			};
			var alternate = ($$anchor) => {
				append($$anchor, root_5$11());
			};
			if_block(node_4, ($$render) => {
				if (get(x).streamer) $$render(consequent_5);
				else $$render(alternate, -1);
			});
			var node_8 = sibling(node_4, 2);
			var consequent_6 = ($$anchor) => {
				Etagere($$anchor, {
					get nom() {
						return get(x).streamer.nom;
					},
					children: ($$anchor, $$slotProps) => {
						var fragment_3 = comment();
						each(first_child(fragment_3), 17, () => get(x).videos, (v) => v.id, ($$anchor, v) => {
							{
								let $0 =   user_derived(() => get(x).source.titre || get(x).streamer.nom);
								let $1 =   user_derived(() => aLHeure(() => quandVideo(get(v))));
								CarteVideo($$anchor, {
									get streamer() {
										return get(x).streamer;
									},
									get chaine() {
										return get($0);
									},
									get video() {
										return get(v);
									},
									get bas() {
										return get($1);
									}
								});
							}
						});
						append($$anchor, fragment_3);
					},
					$$slots: { default: true }
				});
			};
			var alternate_1 = ($$anchor) => {
				var div_3 = root_6$10();
				Fantomes(child(div_3), { n: 4 });
				reset(div_3);
				append($$anchor, div_3);
			};
			if_block(node_8, ($$render) => {
				if (get(x).videos) $$render(consequent_6);
				else $$render(alternate_1, -1);
			});
			reset(section);
			template_effect(($0) => {
				set_class(section, 1, clsx(["ta-rayon", get(or) && "ta-abonnee"]));
				set_attribute(section, "aria-busy", !get(x).videos);
				styles = set_style(section, "", styles, { "--tse-sub-phase": $0 });
			}, [() => get(or) ? phase(get(x).login) : void 0]);
			append($$anchor, section);
		});
		var node_11 = sibling(node_2, 2);
		var consequent_7 = ($$anchor) => {
			var section_1 = root_8$8();
			var div_4 = sibling(child(section_1));
			Fantomes(child(div_4), { n: 4 });
			reset(div_4);
			reset(section_1);
			append($$anchor, section_1);
		};
		if_block(node_11, ($$render) => {
			if (get(vide) && !get(cherche) && (get(attente) || !favoris.fini)) $$render(consequent_7);
		});
		reset(div);
		var node_13 = sibling(div, 2);
		var consequent_8 = ($$anchor) => {
			var fragment_5 = comment();
			key(first_child(fragment_5), () => `${favoris.etageres.length} ${favoris.occupe}`, ($$anchor) => {
				var div_5 = root_9$7();
				attach(div_5, () => enVue(() => favoris.voir(favoris.etageres.length + 6)));
				append($$anchor, div_5);
			});
			append($$anchor, fragment_5);
		};
		if_block(node_13, ($$render) => {
			if (!favoris.fini && !get(cherche)) $$render(consequent_8);
		});
		var node_15 = sibling(node_13, 2);
		var consequent_9 = ($$anchor) => {
			var p_2 = root_10$6();
			var node_16 = child(p_2);
			Icone(node_16, { nom: "note" });
			var span_5 = sibling(node_16);
			var text_4 = child(span_5);
			var button = sibling(text_4);
			var text_5 = only_child(button, true);
			reset(span_5);
			reset(p_2);
			template_effect(($0, $1) => {
				set_text(text_4, `${$0 ?? ""} `);
				set_text(text_5, $1);
			}, [() => t("muettes", {
				n: favoris.muettes.length,
				noms: favoris.muettes.slice(0, 5).map((x) => x.nom).join(", ") + (favoris.muettes.length > 5 ? "…" : "")
			}), () => t("retry")]);
			delegated("click", button, () => favoris.reprendre());
			append($$anchor, p_2);
		};
		if_block(node_15, ($$render) => {
			if (favoris.fini && !get(vide) && !get(cherche) && favoris.muettes.length) $$render(consequent_9);
		});
		var node_17 = sibling(node_15, 2);
		var consequent_10 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("videVideos"));
				let $1 =   user_derived(() => t("videTexte"));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					get texte() {
						return get($1);
					},
					children: ($$anchor, $$slotProps) => {
						var button_1 = root_11$4();
						var text_6 = only_child(button_1, true);
						template_effect(($0) => set_text(text_6, $0), [() => t("chercherMot")]);
						delegated("click", button_1, prononce);
						append($$anchor, button_1);
					},
					$$slots: { default: true }
				});
			}
		};
		var consequent_11 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("rienTient", { duree: dureeDite(temps.minutes) }));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					children: ($$anchor, $$slotProps) => {
						var button_2 = root_12$4();
						var text_7 = only_child(button_2, true);
						template_effect(($0) => set_text(text_7, $0), [() => t("toutesVideos")]);
						delegated("click", button_2, () => temps.minutes = 0);
						append($$anchor, button_2);
					},
					$$slots: { default: true }
				});
			}
		};
		var consequent_13 = ($$anchor) => {
			var fragment_8 = comment();
			var node_18 = first_child(fragment_8);
			var consequent_12 = ($$anchor) => {
				{
					let $0 =   user_derived(() => t("illisibles"));
					let $1 =   user_derived(() => panne(favoris.panne ?? "retry"));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var button_3 = root_13$4();
							var text_8 = only_child(button_3, true);
							template_effect(($0) => set_text(text_8, $0), [() => t("retry")]);
							delegated("click", button_3, () => favoris.reprendre());
							append($$anchor, button_3);
						},
						$$slots: { default: true }
					});
				}
			};
			var alternate_2 = ($$anchor) => {
				{
					let $0 =   user_derived(() => t(favoris.connues ? "favorisSans" : "favorisVide"));
					let $1 =   user_derived(() => t(favoris.connues ? "favorisSansTexte" : "favorisVideTexte"));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var a_2 = root_14$3();
							attribute_effect(a_2, ($0) => ({
								class: "ta-bouton",
								...$0
							}), [() => lien({
								vue: "archives",
								onglet: "videos"
							})]);
							var text_9 = only_child(a_2, true);
							template_effect(($0) => set_text(text_9, $0), [() => t("dernieresVideos")]);
							append($$anchor, a_2);
						},
						$$slots: { default: true }
					});
				}
			};
			if_block(node_18, ($$render) => {
				if (favoris.muettes.length) $$render(consequent_12);
				else $$render(alternate_2, -1);
			});
			append($$anchor, fragment_8);
		};
		if_block(node_17, ($$render) => {
			if (get(vide) && get(cherche) && !favoris.occupe) $$render(consequent_10);
			else if (get(vide) && temps.minutes && favoris.fini && favoris.etageres.length) $$render(consequent_11, 1);
			else if (get(vide) && favoris.fini && !get(attente)) $$render(consequent_13, 2);
		});
		delegated("pointermove", div, function(...$$args) {
			pose.viser?.apply(this, $$args);
		});
		append($$anchor, fragment);
		return pop($$exports);
	}
	delegate(["pointermove", "click"]);

	var CLE$3 = "tse:archives:moments", NOTE = 200;
	function lire() {
		return lireListe(CLE$3).flatMap((x) => {
			const f = fiche(x), { t, note, dit, pris } = x ?? {};
			return f && Number.isFinite(t) && t >= 0 && Number.isFinite(pris) ? [{
				...f,
				t,
				note: typeof note === "string" ? note.slice(0, NOTE) : "",
				dit: typeof dit === "string" ? dit.slice(0, NOTE) : void 0,
				pris
			}] : [];
		});
	}
	var Moments = class {
		#tous =   state(lire());
		get tous() {
			return get(this.#tous);
		}
		set tous(value) {
			set(this.#tous, value);
		}
		#liste =   user_derived(() => this.tous.filter((m) => suit(m.login)).sort((a, b) => b.pris - a.pris));
		get liste() {
			return get(this.#liste);
		}
		set liste(value) {
			set(this.#liste, value);
		}
		constructor() {
			surAutreOnglet([CLE$3], () => {
				this.tous = lire();
			});
		}

		changer(f) {
			const l = f(lire()).slice(-500);
			ecrire$1(CLE$3, l);
			this.tous = l;
		}

		de(video) {
			return this.tous.filter((m) => m.id === video).sort((a, b) => a.t - b.t);
		}
		garder(f, t, dit) {
			const m = {
				...f,
				t: Math.max(0, Math.floor(t)),
				note: "",
				dit: dit?.slice(0, NOTE),
				pris: Math.max(Date.now(), ...this.tous.map((x) => x.pris + 1))
			};
			this.changer((l) => [...l, m]);
			return m;
		}
		noter(m, plus) {
			this.changer((l) => l.map((x) => x.pris === m.pris ? {
				...x,
				...plus,
				note: (plus.note ?? x.note).slice(0, NOTE)
			} : x));
		}
		oter(m) {
			this.changer((l) => l.filter((x) => x.pris !== m.pris));
		}
	};
	var moments = new Moments();

	var nomMoment = (m) => m.note || m.dit || m.titre;

	var root$16 =   from_tree([[
		"section",
		{ class: "ta-rayon ta-moments" },
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				" "
			]
		],
		" ",
		["div", { class: "ta-grille" }]
	]]);
	function MomentsGardes($$anchor, $$props) {
		push($$props, true);
		var section = root$16();
		var div = child(section);
		var text = only_child(child(div), true);
		reset(div);
		var div_1 = sibling(div, 2);
		each(div_1, 21, () => $$props.gardes, (m) => m.pris, ($$anchor, m) => {
			{
				let $0 =   user_derived(() => ({
					...lectureDe(get(m)),
					t: get(m).t
				}));
				let $1 =   user_derived(() => nomMoment(get(m)));
				let $2 =   user_derived(() => streamerDe(get(m)));
				let $3 =   user_derived(() => get(m).note || get(m).dit ? get(m).titre : get(m).chaine);
				let $4 =   user_derived(() => horloge(get(m).t));
				let $5 =   user_derived(() => $$props.quand(() => ilYA(get(m).pris)));
				let $6 =   user_derived(() => [
					{
						nom: t("copierLien"),
						faire: () => void copier(surYoutube({
							video: get(m).id,
							t: get(m).t
						}))
					},
					{
						nom: t("ouvrirYT"),
						href: surYoutube({
							video: get(m).id,
							t: get(m).t
						}),
						faire: () => {}
					},
					{
						nom: t("momentOter"),
						faire: () => moments.oter(get(m))
					}
				]);
				Carte($$anchor, {
					get vers() {
						return get($0);
					},
					get titre() {
						return get($1);
					},
					get vignette() {
						return get(m).id;
					},
					get streamer() {
						return get($2);
					},
					get chaine() {
						return get($3);
					},
					get haut() {
						return get($4);
					},
					get bas() {
						return get($5);
					},
					avant: () => ouvrirFiche(get(m)),
					get menu() {
						return get($6);
					}
				});
			}
		});
		reset(div_1);
		reset(section);
		template_effect(($0) => set_text(text, $0), [() => t("momentsGardes")]);
		append($$anchor, section);
		pop();
	}

	var root$15 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-lien ta-plus-loin"
		},
		" "
	]]);
	var root_1$13 =   from_tree([
		["div", { class: "ta-grille" }],
		" ",
		,
	], 1);
	var root_2$13 =   from_tree([[
		"p",
		{ class: "ta-note" },
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_3$11 =   from_tree([[
		"section",
		{ class: "ta-decouverte ta-mots" },
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				" "
			],
			[
				"p",
				null,
				" "
			]
		],
		" ",
		,
	]]);
	function VosMots($$anchor, $$props) {
		push($$props, true);

		const PAGE = 8;
		let page =   state(PAGE);
		let cachee =   state(proxy(document.hidden));
		const cle = (a) => `${a.id} ${a.mot}`;

		let fraiches =   state(  new Set());
		user_effect(() => {
			const n = alerte.neuves;
			if (get(cachee) || !n.length) return;
			untrack(() => {
				set(fraiches,   new Set([...get(fraiches), ...n.map(cle)]));
				alerte.voir();
			});
		});
		const options = () => document.getElementById("tse-roue")?.click();
		const passages = (a) => fouillerPlusieurs({
			titre: a.titre,
			videos: () => [{
				login: a.login,
				video: a
			}]
		}, a.mot);
		var section = root_3$11();
		event("visibilitychange", $document, () => set(cachee, document.hidden, true));
		var div = child(section);
		var h2 = child(div);
		var text = only_child(h2, true);
		var text_1 = only_child(sibling(h2), true);
		reset(div);
		var node = sibling(div, 2);
		var consequent_1 = ($$anchor) => {
			var fragment = root_1$13();
			var div_1 = first_child(fragment);
			each(div_1, 21, () => $$props.alertes.slice(0, get(page)), (a) => cle(a), ($$anchor, a) => {
				{
					let $0 =   user_derived(() => ({
						...lectureDe(get(a)),
						t: get(a).t
					}));
					let $1 =   user_derived(() => [get(a).de, get(a).a]);
					let $2 =   user_derived(() => streamerDe(get(a)));
					let $3 =   user_derived(() => horloge(get(a).t));
					let $4 =   user_derived(() => $$props.quand(() => get(a).le ? ilYA(get(a).le) : void 0));
					let $5 =   user_derived(() => get(fraiches).has(cle(get(a))));
					let $6 =   user_derived(() => [
						{
							nom: t("motPassages", { n: get(a).n }),
							faire: () => passages(get(a))
						},
						{
							nom: t("ouvrirYT"),
							href: surYoutube({
								video: get(a).id,
								t: get(a).t
							}),
							faire: () => {}
						},
						{
							nom: t("copierLien"),
							faire: () => void copier(surYoutube({
								video: get(a).id,
								t: get(a).t
							}))
						},
						{
							nom: t("motOter"),
							faire: () => alerte.oter(get(a))
						}
					]);
					Carte($$anchor, {
						get vers() {
							return get($0);
						},
						get titre() {
							return get(a).dit;
						},
						get marque() {
							return get($1);
						},
						get vignette() {
							return get(a).id;
						},
						get streamer() {
							return get($2);
						},
						get chaine() {
							return get(a).titre;
						},
						get haut() {
							return get($3);
						},
						get bas() {
							return get($4);
						},
						get neuve() {
							return get($5);
						},
						avant: () => ouvrirFiche(get(a)),
						get menu() {
							return get($6);
						}
					});
				}
			});
			reset(div_1);
			var node_1 = sibling(div_1, 2);
			var consequent = ($$anchor) => {
				var button = root$15();
				var text_2 = only_child(button, true);
				template_effect(($0) => set_text(text_2, $0), [() => t("plus")]);
				delegated("click", button, () => set(page, get(page) + PAGE));
				append($$anchor, button);
			};
			if_block(node_1, ($$render) => {
				if ($$props.alertes.length > get(page)) $$render(consequent);
			});
			append($$anchor, fragment);
		};
		var consequent_2 = ($$anchor) => {
			var p_1 = root_2$13();
			var span = child(p_1);
			var text_3 = child(span);
			var button_1 = sibling(text_3);
			var text_4 = only_child(button_1, true);
			reset(span);
			reset(p_1);
			template_effect(($0, $1) => {
				set_text(text_3, `${$0 ?? ""} `);
				set_text(text_4, $1);
			}, [() => t("motsRien"), () => t("motsOptions")]);
			delegated("click", button_1, options);
			append($$anchor, p_1);
		};
		if_block(node, ($$render) => {
			if ($$props.alertes.length) $$render(consequent_1);
			else if (!$$props.cherche) $$render(consequent_2, 1);
		});
		reset(section);
		template_effect(($0, $1) => {
			set_text(text, $0);
			set_text(text_1, $1);
		}, [() => t("vosMots"), () => enumerer(alerte.mots.map((m) => t("entreGuillemets", { mot: m })))]);
		append($$anchor, section);
		pop();
	}
	delegate(["click"]);

	var root$14 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]]);
	var root_1$12 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_2$12 =   from_tree([[
		"li",
		{ draggable: "true" },
		,
	]]);
	var root_3$10 =   from_tree([[
		"section",
		{ class: "ta-rayon ta-plus-tardes" },
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				" "
			],
			" ",
			[
				"a",
				null,
				,
				" "
			],
			" ",
			,
			" ",
			,
		],
		" ",
		["ol", { class: "ta-grille" }],
		" ",
		[
			"p",
			{
				class: "ta-dit",
				role: "status"
			},
			" "
		]
	]]);
	var root_4$10 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton ta-bouton--fort"
		},
		" "
	]]);
	var root_5$10 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_6$9 =   from_tree([[
		"a",
		null,
		" "
	]]);
	var root_7$9 =   from_tree([
		,
		,
		" ",
		,
		" ",
		,
		" ",
		,
		" ",
		,
	], 1);
	function MaListe($$anchor, $$props) {
		push($$props, true);
		let filtre = prop($$props, "filtre", 15);
		const aLHeure = vieillir();
		const cherche =   user_derived(() => normalize(filtre()).trim());
		const garde = (f) => temps.tient(f) && (!get(cherche) || [
			f.titre,
			f.nom,
			f.login
		].some((x) => normalize(x).includes(get(cherche))));
		const commencees =   user_derived(() => reprises.liste.filter(garde));
		const gardees =   user_derived(() => plusTard.fiches.filter(garde));

		const instants =   user_derived(() => moments.liste.filter((m) => !get(cherche) || [
			m.note,
			m.dit ?? "",
			m.titre,
			m.nom,
			m.login
		].some((x) => normalize(x).includes(get(cherche)))));

		const alertes =   user_derived(() => alerte.mots.length ? alerte.liste.filter((a) => suit(a.login) && temps.tient(a) && (!get(cherche) || [
			a.mot,
			a.dit,
			a.titre,
			a.nom,
			a.login
		].some((x) => normalize(x).includes(get(cherche))))) : []);
		const vide =   user_derived(() => !get(alertes).length && !get(commencees).length && !get(gardees).length && !get(instants).length);

		function prononce() {
			const mot = filtre().trim();
			if (!mot) return;
			const videos = [...new Map((get(vide) ? [
				...reprises.liste,
				...plusTard.fiches,
				...moments.liste
			] : [
				...get(commencees),
				...get(gardees),
				...get(instants)
			]).map((f) => [f.id, {
				login: f.login,
				video: f
			}])).values()];
			fouillerPlusieurs({
				get titre() {
					return t("maListe");
				},
				videos: () => videos
			}, mot);
			if (get(vide)) filtre("");
		}
		let porte =   state("");
		let cible =   state(void 0);
		let grille =   state(void 0);

		let dit =   state("");
		async function placer(f, autre, apres = false) {
			plusTard.placer(f.id, autre?.id, apres);
			set(dit, t("placeListe", {
				titre: f.titre,
				i: plusTard.fiches.findIndex((x) => x.id === f.id) + 1,
				n: plusTard.fiches.length
			}), true);
			await tick();
			get(grille)?.querySelector(`[data-id="${f.id}"] .ta-menu > button`)?.focus({ preventScroll: true });
		}
		const ordre = (f, i) => [...i > 0 ? [{
			nom: t("placerTete"),
			faire: () => void placer(f)
		}, {
			nom: t("placerAvant"),
			faire: () => void placer(f, get(gardees)[i - 1])
		}] : [], ...i < get(gardees).length - 1 ? [{
			nom: t("placerApres"),
			faire: () => void placer(f, get(gardees)[i + 1], true)
		}] : []];
		const prendre = (f) => (e) => {
			set(porte, f.id, true);
			e.dataTransfer.effectAllowed = "move";
			e.dataTransfer.clearData();
			e.dataTransfer.setData("text/x-tse", f.id);
		};
		const survoler = (f) => (e) => {
			if (!get(porte)) return;
			e.preventDefault();
			const r = e.currentTarget.getBoundingClientRect();
			const apres = e.clientX > r.left + r.width / 2;
			if (get(cible)?.id !== f.id || get(cible).apres !== apres) set(cible, f.id === get(porte) ? void 0 : {
				id: f.id,
				apres
			}, true);
		};
		const lacher = (e) => {
			if (!get(porte)) return;
			e.preventDefault();
			if (get(cible)) plusTard.placer(get(porte), get(cible).id, get(cible).apres);
			set(porte, "");
			set(cible, void 0);
		};
		var $$exports = { prononce };
		var fragment = root_7$9();
		var node = first_child(fragment);
		var consequent = ($$anchor) => {
			{
				let $0 =   user_derived(() => !!get(cherche));
				VosMots($$anchor, {
					get alertes() {
						return get(alertes);
					},
					get cherche() {
						return get($0);
					},
					get quand() {
						return aLHeure;
					}
				});
			}
		};
		if_block(node, ($$render) => {
			if (alerte.mots.length && (get(alertes).length || !get(cherche))) $$render(consequent);
		});
		var node_1 = sibling(node, 2);
		var consequent_1 = ($$anchor) => {
			AReprendre($$anchor, { get fiches() {
				return get(commencees);
			} });
		};
		if_block(node_1, ($$render) => {
			if (get(commencees).length) $$render(consequent_1);
		});
		var node_2 = sibling(node_1, 2);
		var consequent_4 = ($$anchor) => {
			var section = root_3$10();
			var div = child(section);
			var h2 = child(div);
			var text = only_child(h2, true);
			var a_1 = sibling(h2, 2);
			attribute_effect(a_1, ($0) => ({
				class: "ta-lien ta-tout-lire",
				...$0
			}), [() => lien({
				...lectureDe(get(gardees)[0]),
				file: true
			})]);
			var node_3 = child(a_1);
			Icone(node_3, {
				nom: "lire",
				taille: 14
			});
			var text_1 = sibling(node_3, 1, true);
			reset(a_1);
			var node_4 = sibling(a_1, 2);
			var consequent_2 = ($$anchor) => {
				var button = root$14();
				var text_2 = only_child(button, true);
				template_effect(($0) => set_text(text_2, $0), [() => t("oterVues")]);
				delegated("click", button, () => plusTard.oterVues());
				append($$anchor, button);
			};
			var d =   user_derived(() => get(gardees).some((f) => vues.est(f.id)));
			if_block(node_4, ($$render) => {
				if (get(d)) $$render(consequent_2);
			});
			var node_5 = sibling(node_4, 2);
			var consequent_3 = ($$anchor) => {
				var p = root_1$12();
				var text_3 = only_child(p, true);
				template_effect(($0) => set_text(text_3, $0), [() => t("listeOrdre")]);
				append($$anchor, p);
			};
			if_block(node_5, ($$render) => {
				if (get(gardees).length > 1) $$render(consequent_3);
			});
			reset(div);
			var ol = sibling(div, 2);
			each(ol, 23, () => get(gardees), (f) => f.id, ($$anchor, f, i) => {
				var li = root_2$12();
				var event_handler =   user_derived(() => prendre(get(f)));
				var event_handler_1 =   user_derived(() => survoler(get(f)));
				var node_6 = child(li);
				{
					let $0 =   user_derived(() => streamerDe(get(f)));
					let $1 =   user_derived(() => aLHeure(() => quandVideo(get(f))));
					let $2 =   user_derived(() => ordre(get(f), get(i)));
					CarteVideo(node_6, {
						get streamer() {
							return get($0);
						},
						get chaine() {
							return get(f).chaine;
						},
						get video() {
							return get(f);
						},
						get liste() {
							return get(f).liste;
						},
						get bas() {
							return get($1);
						},
						file: true,
						get choix() {
							return get($2);
						}
					});
				}
				reset(li);
				template_effect(() => {
					set_attribute(li, "data-id", get(f).id);
					set_class(li, 1, clsx({
						"ta-porte": get(porte) === get(f).id,
						"ta-cible": get(cible)?.id === get(f).id,
						"ta-cible--apres": get(cible)?.id === get(f).id && get(cible).apres
					}));
				});
				event("dragstart", li, function(...$$args) {
					get(event_handler)?.apply(this, $$args);
				});
				event("dragover", li, function(...$$args) {
					get(event_handler_1)?.apply(this, $$args);
				});
				event("dragend", li, () => {
					set(porte, "");
					set(cible, void 0);
				});
				append($$anchor, li);
			});
			reset(ol);
			bind_this(ol, ($$value) => set(grille, $$value), () => get(grille));
			var text_4 = only_child(sibling(ol, 2), true);
			reset(section);
			template_effect(($0, $1) => {
				set_text(text, $0);
				set_text(text_1, $1);
				set_text(text_4, get(dit));
			}, [() => t("plusTard"), () => t("toutLire")]);
			event("dragover", ol, (e) => get(porte) && e.preventDefault());
			event("drop", ol, lacher);
			append($$anchor, section);
		};
		if_block(node_2, ($$render) => {
			if (get(gardees).length) $$render(consequent_4);
		});
		var node_7 = sibling(node_2, 2);
		var consequent_5 = ($$anchor) => {
			MomentsGardes($$anchor, {
				get gardes() {
					return get(instants);
				},
				get quand() {
					return aLHeure;
				}
			});
		};
		if_block(node_7, ($$render) => {
			if (get(instants).length) $$render(consequent_5);
		});
		var node_8 = sibling(node_7, 2);
		var consequent_9 = ($$anchor) => {
			var fragment_4 = comment();
			var node_9 = first_child(fragment_4);
			var consequent_7 = ($$anchor) => {
				{
					let $0 =   user_derived(() => t("videVideos"));
					let $1 =   user_derived(() => t("videTexte"));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var fragment_6 = comment();
							var node_10 = first_child(fragment_6);
							var consequent_6 = ($$anchor) => {
								var button_1 = root_4$10();
								var text_5 = only_child(button_1, true);
								template_effect(($0) => set_text(text_5, $0), [() => t("chercherMot")]);
								delegated("click", button_1, prononce);
								append($$anchor, button_1);
							};
							if_block(node_10, ($$render) => {
								if (reprises.liste.length || plusTard.fiches.length || moments.liste.length) $$render(consequent_6);
							});
							append($$anchor, fragment_6);
						},
						$$slots: { default: true }
					});
				}
			};
			var consequent_8 = ($$anchor) => {
				{
					let $0 =   user_derived(() => t("rienTient", { duree: dureeDite(temps.minutes) }));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						children: ($$anchor, $$slotProps) => {
							var button_2 = root_5$10();
							var text_6 = only_child(button_2, true);
							template_effect(($0) => set_text(text_6, $0), [() => t("toutesVideos")]);
							delegated("click", button_2, () => temps.minutes = 0);
							append($$anchor, button_2);
						},
						$$slots: { default: true }
					});
				}
			};
			var alternate = ($$anchor) => {
				{
					let $0 =   user_derived(() => t("listeVide"));
					let $1 =   user_derived(() => t("listeVideTexte"));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var a_2 = root_6$9();
							attribute_effect(a_2, ($0) => ({
								class: "ta-bouton",
								...$0
							}), [() => lien({
								vue: "archives",
								onglet: "videos"
							})]);
							var text_7 = only_child(a_2, true);
							template_effect(($0) => set_text(text_7, $0), [() => t("dernieresVideos")]);
							append($$anchor, a_2);
						},
						$$slots: { default: true }
					});
				}
			};
			if_block(node_9, ($$render) => {
				if (get(cherche)) $$render(consequent_7);
				else if (temps.minutes && (reprises.liste.length || plusTard.fiches.length)) $$render(consequent_8, 1);
				else $$render(alternate, -1);
			});
			append($$anchor, fragment_4);
		};
		if_block(node_8, ($$render) => {
			if (get(vide)) $$render(consequent_9);
		});
		append($$anchor, fragment);
		return pop($$exports);
	}
	delegate(["click"]);

	var root$13 =   from_tree([[
		"span",
		{
			class: "ta-badge",
			"aria-hidden": "true"
		},
		" "
	], [
		"span",
		{ class: "ta-invisible" },
		" "
	]], 1);
	var root_1$11 =   from_tree([[
		"a",
		null,
		,
		" ",
		,
	]]);
	var root_2$11 =   from_tree([["nav", { class: "ta-onglets" }]]);
	function Onglets($$anchor, $$props) {
		var nav = root_2$11();
		each(nav, 21, () => $$props.onglets, (o) => o.nom, ($$anchor, o) => {
			var a = root_1$11();
			var node = child(a);
			var consequent = ($$anchor) => {
				Icone($$anchor, { nom: "dehors" });
			};
			if_block(node, ($$render) => {
				if (get(o).dehors) $$render(consequent);
			});
			var text = sibling(node, 1, true);
			var node_1 = sibling(text);
			var consequent_1 = ($$anchor) => {
				var fragment_1 = root$13();
				var span = first_child(fragment_1);
				var text_1 = only_child(span, true);
				var text_2 = only_child(sibling(span), true);
				template_effect(() => {
					set_text(text_1, get(o).badge.n > 9 ? "9+" : get(o).badge.n);
					set_text(text_2, get(o).badge.dit);
				});
				append($$anchor, fragment_1);
			};
			if_block(node_1, ($$render) => {
				if (get(o).badge) $$render(consequent_1);
			});
			reset(a);
			template_effect(() => {
				set_attribute(a, "href", get(o).href);
				set_class(a, 1, clsx({ "ta-actif": get(o).actif }));
				set_attribute(a, "aria-current", get(o).actif ? "page" : void 0);
				set_text(text, get(o).nom);
			});
			delegated("click", a, function(...$$args) {
				get(o).clic?.apply(this, $$args);
			});
			append($$anchor, a);
		});
		reset(nav);
		template_effect(() => set_attribute(nav, "aria-label", $$props.nom));
		append($$anchor, nav);
	}
	delegate(["click"]);

	var root$12 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_1$10 =   from_tree([["img", {
		class: "ta-jaquette",
		alt: "",
		width: "72",
		height: "96"
	}]]);
	var root_2$10 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_3$9 =   from_tree([
		[
			"div",
			{ class: "ta-jeu-tete" },
			,
			" ",
			[
				"div",
				null,
				[
					"h2",
					null,
					" "
				],
				,
			],
			" ",
			[
				"a",
				null,
				,
				" "
			]
		],
		" ",
		[
			"div",
			{
				class: "ta-grille",
				role: "presentation"
			},
			,
			" ",
			,
		]
	], 1);
	var root_4$9 =   from_tree([["img", {
		class: "ta-jaquette",
		alt: "",
		width: "30",
		height: "40",
		loading: "lazy"
	}]]);
	var root_5$9 =   from_tree([[
		"a",
		null,
		" ",
		,
	]]);
	var root_6$8 =   from_tree([[
		"section",
		{ class: "ta-rayon ta-rayon--jeu" },
		[
			"div",
			{ class: "ta-etagere-tete ta-etagere-tete--qui" },
			[
				"h2",
				null,
				[
					"a",
					null,
					,
					[
						"span",
						{ class: "ta-nom" },
						" "
					]
				]
			],
			" ",
			[
				"p",
				null,
				" "
			],
			" ",
			,
		],
		" ",
		,
	]]);
	var root_7$8 =   from_tree([[
		"section",
		{
			class: "ta-rayon",
			"aria-hidden": "true"
		},
		[
			"div",
			{ class: "ta-etagere-tete ta-fantome-tete" },
			["span"]
		],
		[
			"div",
			{ class: "ta-piste" },
			,
		]
	]]);
	var root_8$7 =   from_tree([[
		"div",
		{
			class: "ta-favoris",
			role: "presentation"
		},
		,
		" ",
		,
	]]);
	var root_9$6 =   from_tree([["div", { class: "ta-sonde" }]]);
	var root_10$5 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton ta-bouton--fort"
		},
		" "
	]]);
	var root_11$3 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_12$3 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_13$3 =   from_tree([
		,
		,
		" ",
		,
		" ",
		,
		" ",
		,
		" ",
		,
	], 1);
	function ParJeu($$anchor, $$props) {
		push($$props, true);
		const

		carte = ($$anchor, c = noop, niveau = noop) => {
			{
				let $0 =   user_derived(() => aLHeure(() => quandVideo(c().video)));
				CarteVideo($$anchor, {
					get streamer() {
						return c().rayon.streamer;
					},
					get chaine() {
						return c().rayon.chaine;
					},
					get video() {
						return c().video;
					},
					get liste() {
						return c().liste;
					},
					get bas() {
						return get($0);
					},
					get niveau() {
						return niveau();
					}
				});
			}
		};
		let filtre = prop($$props, "filtre", 15);
		const RANGEES = 8;
		const PAGE = 24;
		const PAR_RANGEE = 15;
		const POSE = 2e3;
		const plein = (l) => ($$props.jeu ? l : l.filter((r) => r.cartes.length > 1).slice(0, 3)).reduce((n, r) => n + ($$props.jeu && r.jeu.id !== $$props.jeu ? 0 : r.cartes.length), 0) >= 12;
		const aLHeure = vieillir();
		let lot =   state(RANGEES);
		let page =   state(PAGE);
		user_effect(() => {
			fonds.tour;
			untrack(() => void fonds.voir());
		});
		user_effect(() => {
			const m = setInterval(() => {
				releve.veiller();
				if (!fonds.occupe) fonds.voir();
			}, 2e3);
			return () => clearInterval(m);
		});
		user_effect(() => {
			const l = fonds.rayons;
			untrack(() => {
				if (l.length) parJeu.reconnaitre(l);
			});
		});
		const cherche =   user_derived(() => normalize(filtre()).trim());
		const dit = (c) => [
			c.video.titre,
			c.rayon.streamer.nom,
			c.rayon.login
		].some((x) => normalize(x).includes(get(cherche)));
		const pose = new Pose([]);
		user_effect(() => {
			const neuves = parJeu.rangees(fonds.rayons);
			return untrack(() => pose.poser(neuves, (avant, apres) => $$props.jeu ? !!avant.length : avant.slice(0, get(lot)).some((r, i) => r.jeu.id !== apres[i]?.jeu.id), plein(pose.vu) ? POSE : void 0));
		});
		const toutes =   user_derived(() => pose.vu);

		const tamiser = (r) => ({
			...r,
			cartes: r.cartes.filter((c) => temps.tient(c.video) && (!get(cherche) || normalize(r.jeu.nom).includes(get(cherche)) || dit(c)))
		});
		const rangs =   user_derived(() => {
			const l = get(toutes).filter((r) => r.cartes.length > 1 || get(cherche)).map(tamiser).filter((r) => r.cartes.length);
			if ($$props.tri === "nom") return l.toSorted((a, b) => compare(a.jeu.nom, b.jeu.nom));
			return $$props.tri === "nombre" ? l.toSorted((a, b) => b.cartes.length - a.cartes.length) : l;
		});
		const seul =   user_derived(() => $$props.jeu ? get(toutes).find((r) => r.jeu.id === $$props.jeu) : void 0);
		const cartes =   user_derived(() => get(seul) ? tamiser(get(seul)).cartes : []);
		const nom =   user_derived(() => $$props.jeu ? get(seul)?.jeu.nom ?? parJeu.nomme($$props.jeu)?.nom ?? "" : "");
		const occupe =   user_derived(() => fonds.occupe || parJeu.occupe);
		const fini =   user_derived(() => fonds.fini && !parJeu.occupe);
		const vide =   user_derived(() => $$props.jeu ? !get(cartes).length : !get(rangs).length);
		const reste =   user_derived(() => $$props.jeu ? get(cartes).length > get(page) : get(rangs).length > get(lot));
		const plus = () => {
			if ($$props.jeu) set(page, get(page) + PAGE);
			else set(lot, get(lot) + RANGEES);
		};

		function prononce() {
			const mot = filtre().trim();
			if (!mot) return;
			const sous = get(nom) || t("jeux");
			const l = (get(vide) ? $$props.jeu ? get(seul)?.cartes ?? [] : get(toutes).flatMap((r) => r.cartes) : $$props.jeu ? get(cartes) : get(rangs).slice(0, get(lot)).flatMap((r) => r.cartes)).map((c) => ({
				login: c.rayon.login,
				video: c.video
			}));
			fouillerPlusieurs({
				titre: sous,
				videos: () => l
			}, mot);
			if (get(vide)) filtre("");
		}
		var $$exports = { prononce };
		var fragment_1 = root_13$3();
		var node = first_child(fragment_1);
		LigneFonds(node, {});
		var node_1 = sibling(node, 2);
		var consequent = ($$anchor) => {
			var p = root$12();
			var node_2 = child(p);
			Icone(node_2, { nom: "note" });
			var span = sibling(node_2);
			var text = child(span);
			var button = sibling(text);
			var text_1 = only_child(button, true);
			reset(span);
			reset(p);
			template_effect(($0, $1) => {
				set_text(text, `${$0 ?? ""} `);
				set_text(text_1, $1);
			}, [() => t("jeuMuet"), () => t("retry")]);
			delegated("click", button, () => void parJeu.reconnaitre(fonds.rayons));
			append($$anchor, p);
		};
		if_block(node_1, ($$render) => {
			if (parJeu.panne && !parJeu.occupe) $$render(consequent);
		});
		var node_3 = sibling(node_1, 2);
		var consequent_4 = ($$anchor) => {
			var fragment_2 = root_3$9();
			var div = first_child(fragment_2);
			var node_4 = child(div);
			var consequent_1 = ($$anchor) => {
				var img = root_1$10();
				template_effect(() => set_attribute(img, "src", get(seul).jeu.image));
				append($$anchor, img);
			};
			if_block(node_4, ($$render) => {
				if (get(seul)?.jeu.image) $$render(consequent_1);
			});
			var div_1 = sibling(node_4, 2);
			var h2 = child(div_1);
			var text_2 = only_child(h2, true);
			var node_5 = sibling(h2);
			var consequent_2 = ($$anchor) => {
				var p_1 = root_2$10();
				var text_3 = only_child(p_1, true);
				template_effect(($0) => set_text(text_3, $0), [() => t("jeuCompte", {
					n: get(cartes).length,
					m: get(seul).chaines
				})]);
				append($$anchor, p_1);
			};
			if_block(node_5, ($$render) => {
				if (get(seul)) $$render(consequent_2);
			});
			reset(div_1);
			var a_1 = sibling(div_1, 2);
			attribute_effect(a_1, ($0) => ({
				class: "ta-bouton",
				...$0
			}), [() => lien({
				vue: "archives",
				onglet: "jeux"
			})]);
			var node_6 = child(a_1);
			Icone(node_6, { nom: "gauche" });
			var text_4 = sibling(node_6, 1, true);
			reset(a_1);
			reset(div);
			var div_2 = sibling(div, 2);
			var node_7 = child(div_2);
			each(node_7, 17, () => get(cartes).slice(0, get(page)), (c) => c.video.id, ($$anchor, c) => {
				carte($$anchor, () => get(c), () => 3);
			});
			var node_8 = sibling(node_7, 2);
			var consequent_3 = ($$anchor) => {
				Fantomes($$anchor, { n: 6 });
			};
			if_block(node_8, ($$render) => {
				if (get(vide) && !get(fini) && !get(cherche)) $$render(consequent_3);
			});
			reset(div_2);
			template_effect(($0) => {
				set_text(text_2, get(nom) || "…");
				set_text(text_4, $0);
				set_attribute(div_2, "aria-busy", get(occupe));
			}, [() => t("tousJeux")]);
			delegated("pointermove", div_2, function(...$$args) {
				pose.viser?.apply(this, $$args);
			});
			append($$anchor, fragment_2);
		};
		var alternate = ($$anchor) => {
			var div_3 = root_8$7();
			var node_9 = child(div_3);
			each(node_9, 17, () => get(rangs).slice(0, get(lot)), (r) => r.jeu.id, ($$anchor, r) => {
				const ou =   user_derived(() => lien({
					vue: "archives",
					onglet: "jeux",
					jeu: get(r).jeu.id
				}));
				var section = root_6$8();
				var div_4 = child(section);
				var h2_1 = child(div_4);
				var a_2 = child(h2_1);
				attribute_effect(a_2, () => ({ ...get(ou) }));
				var node_10 = child(a_2);
				var consequent_5 = ($$anchor) => {
					var img_1 = root_4$9();
					template_effect(() => set_attribute(img_1, "src", get(r).jeu.image));
					append($$anchor, img_1);
				};
				if_block(node_10, ($$render) => {
					if (get(r).jeu.image) $$render(consequent_5);
				});
				var text_5 = only_child(sibling(node_10), true);
				reset(a_2);
				reset(h2_1);
				var p_2 = sibling(h2_1, 2);
				var text_6 = only_child(p_2, true);
				var node_11 = sibling(p_2, 2);
				var consequent_6 = ($$anchor) => {
					var a_3 = root_5$9();
					attribute_effect(a_3, ($0) => ({
						class: "ta-lien ta-tout-lire",
						...get(ou),
						"aria-label": `${$0 ?? ""} : ${get(r).jeu.nom ?? ""}`
					}), [() => t("toutAfficher")]);
					var text_7 = child(a_3, true);
					Icone(sibling(text_7), {
						nom: "droite",
						taille: 16
					});
					reset(a_3);
					template_effect(($0) => set_text(text_7, $0), [() => t("toutAfficher")]);
					append($$anchor, a_3);
				};
				if_block(node_11, ($$render) => {
					if (get(r).cartes.length > 4) $$render(consequent_6);
				});
				reset(div_4);
				Etagere(sibling(div_4, 2), {
					get nom() {
						return get(r).jeu.nom;
					},
					children: ($$anchor, $$slotProps) => {
						var fragment_5 = comment();
						each(first_child(fragment_5), 17, () => get(r).cartes.slice(0, PAR_RANGEE), (c) => c.video.id, ($$anchor, c) => {
							carte($$anchor, () => get(c), () => 3);
						});
						append($$anchor, fragment_5);
					},
					$$slots: { default: true }
				});
				reset(section);
				template_effect(($0) => {
					set_text(text_5, get(r).jeu.nom);
					set_text(text_6, $0);
				}, [() => t("jeuCompte", {
					n: get(r).cartes.length,
					m: new Set(get(r).cartes.map((c) => c.rayon.login)).size
				})]);
				append($$anchor, section);
			});
			var node_15 = sibling(node_9, 2);
			var consequent_7 = ($$anchor) => {
				var fragment_7 = comment();
				each(first_child(fragment_7), 16, () => [1, 2], (n) => n, ($$anchor, n) => {
					var section_1 = root_7$8();
					var div_5 = sibling(child(section_1));
					Fantomes(child(div_5), { n: 4 });
					reset(div_5);
					reset(section_1);
					append($$anchor, section_1);
				});
				append($$anchor, fragment_7);
			};
			if_block(node_15, ($$render) => {
				if (get(vide) && !get(cherche) && !get(fini)) $$render(consequent_7);
			});
			reset(div_3);
			template_effect(() => set_attribute(div_3, "aria-busy", get(occupe)));
			delegated("pointermove", div_3, function(...$$args) {
				pose.viser?.apply(this, $$args);
			});
			append($$anchor, div_3);
		};
		if_block(node_3, ($$render) => {
			if ($$props.jeu) $$render(consequent_4);
			else $$render(alternate, -1);
		});
		var node_18 = sibling(node_3, 2);
		var consequent_8 = ($$anchor) => {
			var fragment_8 = comment();
			key(first_child(fragment_8), () => `${get(lot)} ${get(page)}`, ($$anchor) => {
				var div_6 = root_9$6();
				attach(div_6, () => enVue(plus));
				append($$anchor, div_6);
			});
			append($$anchor, fragment_8);
		};
		if_block(node_18, ($$render) => {
			if (get(reste)) $$render(consequent_8);
		});
		var node_20 = sibling(node_18, 2);
		var consequent_9 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("videVideos"));
				let $1 =   user_derived(() => t("videTexte"));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					get texte() {
						return get($1);
					},
					children: ($$anchor, $$slotProps) => {
						var button_1 = root_10$5();
						var text_8 = only_child(button_1, true);
						template_effect(($0) => set_text(text_8, $0), [() => t("chercherMot")]);
						delegated("click", button_1, prononce);
						append($$anchor, button_1);
					},
					$$slots: { default: true }
				});
			}
		};
		var consequent_10 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("rienTient", { duree: dureeDite(temps.minutes) }));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					children: ($$anchor, $$slotProps) => {
						var button_2 = root_11$3();
						var text_9 = only_child(button_2, true);
						template_effect(($0) => set_text(text_9, $0), [() => t("toutesVideos")]);
						delegated("click", button_2, () => temps.minutes = 0);
						append($$anchor, button_2);
					},
					$$slots: { default: true }
				});
			}
		};
		var consequent_12 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("jeuxRien"));
				let $1 =   user_derived(() => t("jeuxRienTexte"));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					get texte() {
						return get($1);
					},
					children: ($$anchor, $$slotProps) => {
						var fragment_12 = comment();
						var node_21 = first_child(fragment_12);
						var consequent_11 = ($$anchor) => {
							var button_3 = root_12$3();
							var text_10 = only_child(button_3, true);
							template_effect(($0) => {
								button_3.disabled = fonds.creuse;
								set_text(text_10, $0);
							}, [() => t("fondsLoin")]);
							delegated("click", button_3, () => void fonds.approfondir());
							append($$anchor, button_3);
						};
						if_block(node_21, ($$render) => {
							if (fonds.plusLoin) $$render(consequent_11);
						});
						append($$anchor, fragment_12);
					},
					$$slots: { default: true }
				});
			}
		};
		if_block(node_20, ($$render) => {
			if (get(vide) && get(cherche) && !get(occupe)) $$render(consequent_9);
			else if (get(vide) && get(fini) && temps.minutes && get(toutes).length) $$render(consequent_10, 1);
			else if (get(vide) && get(fini) && !fonds.panne && !parJeu.panne) $$render(consequent_12, 2);
		});
		append($$anchor, fragment_1);
		return pop($$exports);
	}
	delegate(["click", "pointermove"]);

	var root$11 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		" "
	]]);
	var root_1$9 =   from_tree([["span", {
		class: "ta-anneau",
		"aria-hidden": "true"
	}]]);
	var root_2$9 =   from_tree([[
		"span",
		null,
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-lien"
			},
			" "
		]
	]]);
	var root_3$8 =   from_tree([[
		"p",
		{
			class: "ta-note ta-note--compte",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			,
		]
	]]);
	var root_4$8 =   from_tree([["div", { class: "ta-sonde" }]]);
	var root_5$8 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_6$7 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton ta-bouton--fort"
		},
		" "
	]]);
	var root_7$7 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_8$6 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_9$5 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_10$4 =   from_tree([
		,
		,
		" ",
		,
		" ",
		[
			"div",
			{
				class: "ta-grille",
				role: "presentation"
			},
			,
			" ",
			,
		],
		" ",
		,
		" ",
		,
		" ",
		,
	], 1);
	function Recentes($$anchor, $$props) {
		push($$props, true);
		let filtre = prop($$props, "filtre", 15);
		const PAGE = 24;
		const aLHeure = vieillir();
		user_effect(() => {
			const videos = $$props.onglet === "videos";
			accueil.tour;
			untrack(() => void (videos ? accueil.voirVideos(PAGE) : accueil.voir(PAGE)));
		});
		user_effect(() => {
			const videos = $$props.onglet === "videos";
			const voir = () => untrack(() => {
				releve.veiller();
				accueil.suivre(videos);
			});
			voir();
			const m = setInterval(voir, 1e3);
			return () => clearInterval(m);
		});
		const occupe =   user_derived(() => $$props.onglet === "videos" ? accueil.occupeVideos : accueil.occupe);

		const compte =   user_derived(() => {
			if (!accueil.suivies) return "";
			const fait = accueil.cherche ? accueil.connues : accueil;
			if (!fait) return get(vide) ? t("chercheChaines", {
				fait: accueil.cherchees,
				n: accueil.suivies
			}) : "\xA0";
			return t(fait.suivies >= 600 && releve.connues > 600 ? "compteBorne" : "compteChaines", {
				n: fait.suivies,
				total: releve.connues,
				m: fait.trouvees
			});
		});

		const attendListe =   user_derived(() => releve.etat === "cours" || releve.etat === "attente");
		const listeIncomplete =   user_derived(() => releve.etat === "partielle" && !accueil.cherche);
		const charge =   user_derived(() => get(attendListe) || accueil.cherche || get(occupe));

		const lot =   user_derived(() => $$props.onglet === "videos" ? accueil.vouluVideos : accueil.voulu);

		const CALME = 2e3;
		const cleDe = (c) => c && ("video" in c ? c.video.id : c.playlist.id);
		const pose = new Pose(untrack(() => ({
			videos: accueil.videos,
			cartes: accueil.cartes
		})));
		const posees =   user_derived(() => pose.vu);
		user_effect(() => {
			const neuves = {
				videos: accueil.videos,
				cartes: accueil.cartes
			};
			return untrack(() => pose.poser(neuves, (avant, apres) => {
				const [a, b] = $$props.onglet === "videos" ? [avant.videos, apres.videos] : [avant.cartes, apres.cartes];
				return !!b.length && a.slice(0, get(lot)).some((c, i) => cleDe(c) !== cleDe(b[i]));
			}, ($$props.onglet === "videos" ? pose.vu.videos : pose.vu.cartes).length >= 12 ? CALME : void 0));
		});
		const cherche =   user_derived(() => normalize(filtre()).trim());
		const garde = (mot, ...textes) => !mot || textes.some((x) => normalize(x).includes(mot));
		const cartesDe = (mot, toutes = accueil.cartes) => {
			const c = toutes.filter((x) => garde(mot, nomListe(x.playlist), x.streamer.nom, x.streamer.login, x.chaineYT.titre));
			if ($$props.tri === "nom") return c.toSorted((a, b) => compare(a.streamer.nom, b.streamer.nom) || b.playlist.tri - a.playlist.tri);
			if ($$props.tri === "nombre") return c.toSorted((a, b) => (b.playlist.nombre ?? 0) - (a.playlist.nombre ?? 0));
			return c;
		};
		const videosDe = (mot, toutes = accueil.videos) => toutes.filter((x) => temps.tient(x.video) && garde(mot, x.video.titre, x.streamer.nom, x.streamer.login));
		const cartes =   user_derived(() => cartesDe(get(cherche), get(posees).cartes));
		const videos =   user_derived(() => videosDe(get(cherche), get(posees).videos));
		const vide =   user_derived(() => $$props.onglet === "videos" ? !get(videos).length : !get(cartes).length);
		const fini =   user_derived(() => $$props.onglet === "videos" ? accueil.finiVideos : accueil.fini);

		const attente =   user_derived(() => !accueil.suivies && (releve.tot || get(attendListe) || releve.connues > 0));
		const total =   user_derived(() => $$props.onglet === "videos" ? get(videos).length : get(cartes).length);
		const combien =   user_derived(() => Math.min(get(total), get(lot)));
		const plus = () => {
			if ($$props.onglet === "videos") accueil.voirVideos((temps.minutes ? get(lot) : get(combien)) + PAGE);
			else accueil.voir(get(combien) + PAGE);
		};
		const reprendre = () => accueil.oublier();

		function prononce() {
			const mot = filtre().trim();
			if (!mot) return;
			const parmi = get(vide) ? "" : get(cherche);
			fouillerPlusieurs($$props.onglet === "videos" ? {
				get titre() {
					return parmi ? t("dernieresMot", { mot }) : t("vosDernieres");
				},
				videos: () => videosDe(parmi).slice(0, parmi ? void 0 : get(lot)).map((c) => ({
					login: c.streamer.login,
					video: c.video
				})),
				remplit: () => accueil.occupeVideos
			} : {
				get titre() {
					return parmi ? t("archivesMot", { mot }) : t("vosArchives");
				},
				playlists: () => cartesDe(parmi).slice(0, parmi ? void 0 : get(lot)).map((c) => ({
					login: c.streamer.login,
					de: c.chaineYT,
					playlist: c.playlist
				})),
				remplit: () => accueil.occupe
			}, mot);
			if (get(vide)) filtre("");
		}
		var $$exports = { prononce };
		var fragment = root_10$4();
		var node = first_child(fragment);
		var consequent = ($$anchor) => {
			var p = root$11();
			var node_1 = child(p);
			Icone(node_1, { nom: "note" });
			var text = sibling(node_1, 1, true);
			reset(p);
			template_effect(($0) => set_text(text, $0), [() => panne(accueil.panne)]);
			append($$anchor, p);
		};
		if_block(node, ($$render) => {
			if (accueil.panne === "blocked" && !get(vide)) $$render(consequent);
		});
		var node_2 = sibling(node, 2);
		var consequent_4 = ($$anchor) => {
			var p_1 = root_3$8();
			var node_3 = child(p_1);
			var consequent_1 = ($$anchor) => {
				append($$anchor, root_1$9());
			};
			if_block(node_3, ($$render) => {
				if (get(vide) && get(charge)) $$render(consequent_1);
			});
			var span_1 = sibling(node_3);
			var text_1 = child(span_1, true);
			var node_4 = sibling(text_1);
			var consequent_2 = ($$anchor) => {
				var text_2 = text();
				template_effect(($0) => set_text(text_2, `${get(compte) ? " · " : ""}${$0 ?? ""}`), [() => t("lectureListe")]);
				append($$anchor, text_2);
			};
			var consequent_3 = ($$anchor) => {
				var span_2 = root_2$9();
				var text_3 = child(span_2);
				var button = sibling(text_3);
				var text_4 = only_child(button, true);
				reset(span_2);
				template_effect(($0, $1) => {
					set_text(text_3, `${get(compte) ? "· " : ""}${$0 ?? ""} `);
					set_text(text_4, $1);
				}, [() => t(releve.bientot ? "listeReprend" : "listeIncomplete"), () => t(releve.bientot ? "relireMaintenant" : "relireSuivies")]);
				delegated("click", button, () => void releve.relever());
				append($$anchor, span_2);
			};
			if_block(node_4, ($$render) => {
				if (get(attendListe) && get(vide)) $$render(consequent_2);
				else if (get(listeIncomplete)) $$render(consequent_3, 1);
			});
			reset(span_1);
			reset(p_1);
			template_effect(() => set_text(text_1, get(compte)));
			append($$anchor, p_1);
		};
		if_block(node_2, ($$render) => {
			if (!get(cherche) && (get(compte) || get(attendListe) && get(vide) || get(listeIncomplete))) $$render(consequent_4);
		});
		var div = sibling(node_2, 2);
		var node_5 = child(div);
		var consequent_5 = ($$anchor) => {
			var fragment_2 = comment();
			each(first_child(fragment_2), 17, () => get(videos).slice(0, get(lot)), (c) => c.video.id, ($$anchor, c) => {
				{
					let $0 =   user_derived(() => get(c).source.titre || get(c).streamer.nom);
					let $1 =   user_derived(() => aLHeure(() => quandVideo(get(c).video)));
					CarteVideo($$anchor, {
						get streamer() {
							return get(c).streamer;
						},
						get chaine() {
							return get($0);
						},
						get video() {
							return get(c).video;
						},
						get bas() {
							return get($1);
						},
						niveau: 2
					});
				}
			});
			append($$anchor, fragment_2);
		};
		var alternate = ($$anchor) => {
			var fragment_4 = comment();
			each(first_child(fragment_4), 17, () => get(cartes).slice(0, get(lot)), (c) => c.playlist.id, ($$anchor, c) => {
				const n =   user_derived(() => vues.combien(get(c).playlist.videos));
				const ou =   user_derived(() => avancee(get(c).playlist, get(n)));
				{
					let $0 =   user_derived(() => ({
						vue: "chaine",
						login: get(c).streamer.login,
						liste: get(c).playlist.id
					}));
					let $1 =   user_derived(() => nomListe(get(c).playlist));
					let $2 =   user_derived(() => get(ou) || (get(c).playlist.nombre ? t("nVideos", { n: get(c).playlist.nombre }) : void 0));
					let $3 =   user_derived(() => !!get(ou) && get(n) === get(c).playlist.videos.length);
					let $4 =   user_derived(() => aLHeure(() => get(c).playlist.quand && (get(c).playlist.exacte ? get(c).playlist.quand() : t("majLe", { quand: get(c).playlist.quand() }))));
					let $5 =   user_derived(() => menuListe(get(c).streamer.login, get(c).playlist.id, get(c).source));
					Carte($$anchor, {
						get vers() {
							return get($0);
						},
						get titre() {
							return get($1);
						},
						get vignette() {
							return get(c).playlist.vignette;
						},
						get streamer() {
							return get(c).streamer;
						},
						get chaine() {
							return get(c).chaineYT.titre;
						},
						get haut() {
							return get($2);
						},
						pile: true,
						get vue() {
							return get($3);
						},
						get bas() {
							return get($4);
						},
						get menu() {
							return get($5);
						},
						niveau: 2
					});
				}
			});
			append($$anchor, fragment_4);
		};
		if_block(node_5, ($$render) => {
			if ($$props.onglet === "videos") $$render(consequent_5);
			else $$render(alternate, -1);
		});
		var node_8 = sibling(node_5, 2);
		var consequent_6 = ($$anchor) => {
			{
				let $0 =   user_derived(() => get(vide) ? 9 : 3);
				Fantomes($$anchor, { get n() {
					return get($0);
				} });
			}
		};
		if_block(node_8, ($$render) => {
			if (!get(fini) && (get(occupe) || !get(cherche)) || get(vide) && get(attente)) $$render(consequent_6);
		});
		reset(div);
		var node_9 = sibling(div, 2);
		var consequent_7 = ($$anchor) => {
			var fragment_7 = comment();
			key(first_child(fragment_7), () => `${$$props.onglet} ${Math.floor(get(combien) / PAGE)} ${get(occupe)}`, ($$anchor) => {
				var div_1 = root_4$8();
				attach(div_1, () => enVue(plus));
				append($$anchor, div_1);
			});
			append($$anchor, fragment_7);
		};
		if_block(node_9, ($$render) => {
			if (!get(fini) && !get(cherche) || get(total) > get(lot)) $$render(consequent_7);
		});
		var node_11 = sibling(node_9, 2);
		var consequent_8 = ($$anchor) => {
			var p_2 = root_5$8();
			var node_12 = child(p_2);
			Icone(node_12, { nom: "note" });
			var span_3 = sibling(node_12);
			var text_5 = child(span_3);
			var button_1 = sibling(text_5);
			var text_6 = only_child(button_1, true);
			reset(span_3);
			reset(p_2);
			template_effect(($0, $1) => {
				set_text(text_5, `${$0 ?? ""} `);
				set_text(text_6, $1);
			}, [() => t("muettes", {
				n: accueil.muettes.length,
				noms: accueil.muettes.slice(0, 5).map((x) => x.nom).join(", ") + (accueil.muettes.length > 5 ? "…" : "")
			}), () => t("retry")]);
			delegated("click", button_1, reprendre);
			append($$anchor, p_2);
		};
		if_block(node_11, ($$render) => {
			if (get(fini) && !get(vide) && !get(cherche) && accueil.muettes.length) $$render(consequent_8);
		});
		var node_13 = sibling(node_11, 2);
		var consequent_9 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t($$props.onglet === "videos" ? "videVideos" : "videListes"));
				let $1 =   user_derived(() => t("videTexte"));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					get texte() {
						return get($1);
					},
					children: ($$anchor, $$slotProps) => {
						var button_2 = root_6$7();
						var text_7 = only_child(button_2, true);
						template_effect(($0) => set_text(text_7, $0), [() => t("chercherMot")]);
						delegated("click", button_2, prononce);
						append($$anchor, button_2);
					},
					$$slots: { default: true }
				});
			}
		};
		var consequent_10 = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("rienTient", { duree: dureeDite(temps.minutes) }));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					children: ($$anchor, $$slotProps) => {
						var button_3 = root_7$7();
						var text_8 = only_child(button_3, true);
						template_effect(($0) => set_text(text_8, $0), [() => t("toutesVideos")]);
						delegated("click", button_3, () => temps.minutes = 0);
						append($$anchor, button_3);
					},
					$$slots: { default: true }
				});
			}
		};
		var consequent_13 = ($$anchor) => {
			var fragment_10 = comment();
			var node_14 = first_child(fragment_10);
			var consequent_11 = ($$anchor) => {
				{
					let $0 =   user_derived(() => t("illisibles"));
					let $1 =   user_derived(() => panne(accueil.panne));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var button_4 = root_8$6();
							var text_9 = only_child(button_4, true);
							template_effect(($0) => set_text(text_9, $0), [() => t("retry")]);
							delegated("click", button_4, reprendre);
							append($$anchor, button_4);
						},
						$$slots: { default: true }
					});
				}
			};
			var consequent_12 = ($$anchor) => {
				{
					let $0 =   user_derived(() => t("sansSuivie"));
					let $1 =   user_derived(() => t("sansSuivieTexte"));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var button_5 = root_9$5();
							var text_10 = only_child(button_5, true);
							template_effect(($0) => set_text(text_10, $0), [() => t("retry")]);
							delegated("click", button_5, reprendre);
							append($$anchor, button_5);
						},
						$$slots: { default: true }
					});
				}
			};
			var alternate_1 = ($$anchor) => {
				{
					let $0 =   user_derived(() => t("aucuneArchive"));
					let $1 =   user_derived(() => t("aucuneTexte"));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						}
					});
				}
			};
			if_block(node_14, ($$render) => {
				if (accueil.panne) $$render(consequent_11);
				else if (!accueil.suivies) $$render(consequent_12, 1);
				else $$render(alternate_1, -1);
			});
			append($$anchor, fragment_10);
		};
		if_block(node_13, ($$render) => {
			if (get(vide) && get(cherche) && !get(occupe)) $$render(consequent_9);
			else if (get(vide) && $$props.onglet === "videos" && temps.minutes && get(fini) && accueil.videos.length) $$render(consequent_10, 1);
			else if (get(vide) && get(fini) && !get(attente)) $$render(consequent_13, 2);
		});
		template_effect(() => set_attribute(div, "aria-busy", get(charge)));
		delegated("pointermove", div, function(...$$args) {
			pose.viser?.apply(this, $$args);
		});
		append($$anchor, fragment);
		return pop($$exports);
	}
	delegate(["click", "pointermove"]);

	var root$10 =   from_tree([[
		"option",
		null,
		" "
	]]);
	var root_1$8 =   from_tree([[
		"label",
		{ class: "ta-tri" },
		" ",
		[
			"span",
			{ class: "ta-liste" },
			[
				"select",
				null,
				[
					"option",
					null,
					" "
				],
				,
			],
			,
		]
	]]);
	var root_2$8 =   from_tree([[
		"label",
		{ class: "ta-tri" },
		" ",
		[
			"span",
			{ class: "ta-liste" },
			[
				"select",
				null,
				[
					"option",
					null,
					" "
				],
				[
					"option",
					null,
					" "
				]
			],
			,
		]
	]]);
	var root_3$7 =   from_tree([[
		"label",
		{ class: "ta-tri" },
		" ",
		[
			"span",
			{ class: "ta-liste" },
			[
				"select",
				null,
				[
					"option",
					null,
					" "
				],
				[
					"option",
					null,
					" "
				],
				[
					"option",
					null,
					" "
				]
			],
			,
		]
	]]);
	var root_4$7 =   from_tree([[
		"label",
		{ class: "ta-tri" },
		" ",
		[
			"span",
			{ class: "ta-liste" },
			[
				"select",
				null,
				[
					"option",
					null,
					" "
				],
				[
					"option",
					null,
					" "
				],
				[
					"option",
					null,
					" "
				]
			],
			,
		]
	]]);
	var root_5$7 =   from_tree([["span", {
		class: "ta-anneau",
		"aria-hidden": "true"
	}]]);
	var root_6$6 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		" "
	]]);
	var root_7$6 =   from_tree([[
		"p",
		{ class: "ta-aide" },
		[
			"button",
			{
				type: "button",
				class: "ta-lien"
			},
			" "
		],
		" ",
		[
			"kbd",
			null,
			" "
		]
	]]);
	var root_8$5 =   from_tree([
		[
			"h1",
			{ class: "ta-titre" },
			" "
		],
		" ",
		[
			"div",
			{ class: "ta-onglets-place" },
			,
		],
		" ",
		[
			"div",
			{ class: "ta-barre" },
			,
			" ",
			[
				"div",
				{ class: "ta-barre-droite" },
				,
				" ",
				,
				" ",
				[
					"button",
					{
						type: "button",
						class: "ta-bouton ta-surprise"
					},
					,
					" "
				]
			]
		],
		" ",
		,
		" ",
		,
		" ",
		,
	], 1);
	function Archives($$anchor, $$props) {
		push($$props, true);
		let filtre =   state("");
		let tri =   state("date");
		let triJeux =   state("recent");
		let triFavoris =   state("visites");

		let ecran =   state(void 0);
		const prononce = () => get(ecran)?.prononce();
		const vers = (o, nom) => {
			const { href, onclick } = lien({
				vue: "archives",
				onglet: o
			});
			return {
				nom,
				href,
				clic: onclick,
				actif: $$props.onglet === o
			};
		};

		const neuves =   user_derived(() => new Set(alerte.neuves.map((a) => a.id)).size);
		user_effect(() => {
			let vivant = !navigator.connection?.saveData;
			untrack(() => void (async () => {
				for (const preparer of [
					() => favoris.voir(6),
					() => accueil.voirVideos(24),
					() => fonds.voir(),
					() => parJeu.reconnaitre(fonds.rayons),
					() => ceJour.voir(2),
					() => accueil.voir(24)
				]) {
					await calme();
					if (!vivant) return;
					await preparer();
				}
			})());
			return () => {
				vivant = false;
			};
		});
		async function surprendre() {
			const f = await surprise.tirer(temps.tient);
			if (!f || chemin.route?.vue !== "archives") return;
			ouvrirFiche(f);
			chemin.aller(lectureDe(f));
		}
		var fragment = root_8$5();
		var h1 = first_child(fragment);
		var text = only_child(h1, true);
		var div = sibling(h1, 2);
		var node = child(div);
		{
			let $0 =   user_derived(() => t("archives"));
			let $1 =   user_derived(() => [
				vers("favoris", t("favoris")),
				vers("videos", t("dernieresVideos")),
				vers("playlists", t("playlists")),
				vers("jeux", t("jeux")),
				vers("decouvrir", t("decouvrir")),
				{
					...vers("liste", t("maListe")),
					badge: get(neuves) ? {
						n: get(neuves),
						dit: t("alertesN", { n: get(neuves) })
					} : void 0
				}
			]);
			Onglets(node, {
				get nom() {
					return get($0);
				},
				get onglets() {
					return get($1);
				}
			});
		}
		reset(div);
		var div_1 = sibling(div, 2);
		var node_1 = child(div_1);
		{
			let $0 =   user_derived(() => t("champArchives"));
			Champ(node_1, {
				get texte() {
					return get($0);
				},
				large: 340,
				entree: prononce,
				get valeur() {
					return get(filtre);
				},
				set valeur($$value) {
					set(filtre, $$value, true);
				}
			});
		}
		var div_2 = sibling(node_1, 2);
		var node_2 = child(div_2);
		var consequent = ($$anchor) => {
			var label = root_1$8();
			var text_1 = child(label);
			var span = sibling(text_1);
			var select = child(span);
			var option = child(select);
			var text_2 = only_child(option, true);
			option.value = option.__value = 0;
			each(sibling(option), 16, () => TEMPS, (n) => n, ($$anchor, n) => {
				var option_1 = root$10();
				var text_3 = only_child(option_1, true);
				var option_1_value = {};
				template_effect(($0) => {
					set_text(text_3, $0);
					if (option_1_value !== (option_1_value = n)) option_1.value = (option_1.__value = option_1_value) ?? "";
				}, [() => dureeDite(n)]);
				append($$anchor, option_1);
			});
			reset(select);
			init_select(select);
			Icone(sibling(select), { nom: "chevron" });
			reset(span);
			reset(label);
			template_effect(($0, $1, $2) => {
				set_attribute(label, "title", $0);
				set_text(text_1, `${$1 ?? ""} `);
				set_text(text_2, $2);
			}, [
				() => t("jaiAide"),
				() => t("jai"),
				() => t("jaiTout")
			]);
			bind_select_value(select, () => temps.minutes, ($$value) => temps.minutes = $$value);
			append($$anchor, label);
		};
		if_block(node_2, ($$render) => {
			if ($$props.onglet !== "playlists") $$render(consequent);
		});
		var node_5 = sibling(node_2, 2);
		var consequent_1 = ($$anchor) => {
			var label_1 = root_2$8();
			var text_4 = child(label_1);
			var span_1 = sibling(text_4);
			var select_1 = child(span_1);
			var option_2 = child(select_1);
			var text_5 = only_child(option_2, true);
			option_2.value = option_2.__value = "visites";
			var option_3 = sibling(option_2);
			var text_6 = only_child(option_3, true);
			option_3.value = option_3.__value = "abonnements";
			reset(select_1);
			init_select(select_1);
			Icone(sibling(select_1), { nom: "tri" });
			reset(span_1);
			reset(label_1);
			template_effect(($0, $1, $2) => {
				set_text(text_4, `${$0 ?? ""} `);
				set_text(text_5, $1);
				set_text(text_6, $2);
			}, [
				() => t("trierPar"),
				() => t("triVisites"),
				() => t("triAbonnements")
			]);
			bind_select_value(select_1, () => get(triFavoris), ($$value) => set(triFavoris, select_1.multiple ? proxy_selection(get(triFavoris), $$value) : $$value));
			append($$anchor, label_1);
		};
		var consequent_2 = ($$anchor) => {
			var label_2 = root_3$7();
			var text_7 = child(label_2);
			var span_2 = sibling(text_7);
			var select_2 = child(span_2);
			var option_4 = child(select_2);
			var text_8 = only_child(option_4, true);
			option_4.value = option_4.__value = "date";
			var option_5 = sibling(option_4);
			var text_9 = only_child(option_5, true);
			option_5.value = option_5.__value = "nom";
			var option_6 = sibling(option_5);
			var text_10 = only_child(option_6, true);
			option_6.value = option_6.__value = "nombre";
			reset(select_2);
			init_select(select_2);
			Icone(sibling(select_2), { nom: "tri" });
			reset(span_2);
			reset(label_2);
			template_effect(($0, $1, $2, $3) => {
				set_text(text_7, `${$0 ?? ""} `);
				set_text(text_8, $1);
				set_text(text_9, $2);
				set_text(text_10, $3);
			}, [
				() => t("trierPar"),
				() => t("triDate"),
				() => t("triNom"),
				() => t("triNombre")
			]);
			bind_select_value(select_2, () => get(tri), ($$value) => set(tri, select_2.multiple ? proxy_selection(get(tri), $$value) : $$value));
			append($$anchor, label_2);
		};
		var consequent_3 = ($$anchor) => {
			var label_3 = root_4$7();
			var text_11 = child(label_3);
			var span_3 = sibling(text_11);
			var select_3 = child(span_3);
			var option_7 = child(select_3);
			var text_12 = only_child(option_7, true);
			option_7.value = option_7.__value = "recent";
			var option_8 = sibling(option_7);
			var text_13 = only_child(option_8, true);
			option_8.value = option_8.__value = "nombre";
			var option_9 = sibling(option_8);
			var text_14 = only_child(option_9, true);
			option_9.value = option_9.__value = "nom";
			reset(select_3);
			init_select(select_3);
			Icone(sibling(select_3), { nom: "tri" });
			reset(span_3);
			reset(label_3);
			template_effect(($0, $1, $2, $3) => {
				set_text(text_11, `${$0 ?? ""} `);
				set_text(text_12, $1);
				set_text(text_13, $2);
				set_text(text_14, $3);
			}, [
				() => t("trierPar"),
				() => t("triDate"),
				() => t("triNombre"),
				() => t("triJeu")
			]);
			bind_select_value(select_3, () => get(triJeux), ($$value) => set(triJeux, select_3.multiple ? proxy_selection(get(triJeux), $$value) : $$value));
			append($$anchor, label_3);
		};
		if_block(node_5, ($$render) => {
			if ($$props.onglet === "favoris") $$render(consequent_1);
			else if ($$props.onglet === "playlists") $$render(consequent_2, 1);
			else if ($$props.onglet === "jeux" && !$$props.jeu) $$render(consequent_3, 2);
		});
		var button = sibling(node_5, 2);
		var node_9 = child(button);
		var consequent_4 = ($$anchor) => {
			append($$anchor, root_5$7());
		};
		var alternate = ($$anchor) => {
			Icone($$anchor, { nom: "de" });
		};
		if_block(node_9, ($$render) => {
			if (surprise.cherche) $$render(consequent_4);
			else $$render(alternate, -1);
		});
		var text_15 = sibling(node_9, 1, true);
		reset(button);
		reset(div_2);
		reset(div_1);
		var node_10 = sibling(div_1, 2);
		var consequent_5 = ($$anchor) => {
			var p = root_6$6();
			var node_11 = child(p);
			Icone(node_11, { nom: "note" });
			var text_16 = sibling(node_11, 1, true);
			reset(p);
			template_effect(($0) => set_text(text_16, $0), [() => temps.minutes ? t("surpriseRienEn", { duree: dureeDite(temps.minutes) }) : t("surpriseRien")]);
			append($$anchor, p);
		};
		if_block(node_10, ($$render) => {
			if (surprise.rien) $$render(consequent_5);
		});
		var node_12 = sibling(node_10, 2);
		var consequent_6 = ($$anchor) => {
			var p_1 = root_7$6();
			var button_1 = child(p_1);
			var text_17 = only_child(button_1, true);
			var text_18 = only_child(sibling(button_1, 2), true);
			reset(p_1);
			template_effect(($0, $1) => {
				set_text(text_17, $0);
				set_text(text_18, $1);
			}, [() => t("chercherDit", { mot: get(filtre).trim() }), () => t("toucheEntree")]);
			delegated("click", button_1, prononce);
			append($$anchor, p_1);
		};
		var d =   user_derived(() => normalize(get(filtre)).trim());
		if_block(node_12, ($$render) => {
			if (get(d)) $$render(consequent_6);
		});
		var node_13 = sibling(node_12, 2);
		var consequent_7 = ($$anchor) => {
			bind_this(Favoris($$anchor, {
				get tri() {
					return get(triFavoris);
				},
				get filtre() {
					return get(filtre);
				},
				set filtre($$value) {
					set(filtre, $$value, true);
				}
			}), ($$value) => set(ecran, $$value, true), () => get(ecran));
		};
		var consequent_8 = ($$anchor) => {
			bind_this(MaListe($$anchor, {
				get filtre() {
					return get(filtre);
				},
				set filtre($$value) {
					set(filtre, $$value, true);
				}
			}), ($$value) => set(ecran, $$value, true), () => get(ecran));
		};
		var consequent_9 = ($$anchor) => {
			var fragment_4 = comment();
			key(first_child(fragment_4), () => $$props.jeu, ($$anchor) => {
				bind_this(ParJeu($$anchor, {
					get jeu() {
						return $$props.jeu;
					},
					get tri() {
						return get(triJeux);
					},
					get filtre() {
						return get(filtre);
					},
					set filtre($$value) {
						set(filtre, $$value, true);
					}
				}), ($$value) => set(ecran, $$value, true), () => get(ecran));
			});
			append($$anchor, fragment_4);
		};
		var consequent_10 = ($$anchor) => {
			bind_this(Decouvrir($$anchor, {
				get filtre() {
					return get(filtre);
				},
				set filtre($$value) {
					set(filtre, $$value, true);
				}
			}), ($$value) => set(ecran, $$value, true), () => get(ecran));
		};
		var alternate_1 = ($$anchor) => {
			bind_this(Recentes($$anchor, {
				get onglet() {
					return $$props.onglet;
				},
				get tri() {
					return get(tri);
				},
				get filtre() {
					return get(filtre);
				},
				set filtre($$value) {
					set(filtre, $$value, true);
				}
			}), ($$value) => set(ecran, $$value, true), () => get(ecran));
		};
		if_block(node_13, ($$render) => {
			if ($$props.onglet === "favoris") $$render(consequent_7);
			else if ($$props.onglet === "liste") $$render(consequent_8, 1);
			else if ($$props.onglet === "jeux") $$render(consequent_9, 2);
			else if ($$props.onglet === "decouvrir") $$render(consequent_10, 3);
			else $$render(alternate_1, -1);
		});
		template_effect(($0, $1, $2) => {
			set_text(text, $0);
			set_attribute(button, "title", $1);
			button.disabled = surprise.cherche;
			set_text(text_15, $2);
		}, [
			() => t("archives"),
			() => t("surprendsAide"),
			() => t("surprends")
		]);
		delegated("click", button, () => void surprendre());
		append($$anchor, fragment);
		pop();
	}
	delegate(["click"]);

	var root$9 =   from_tree([[
		"span",
		{ class: "ta-avancee" },
		,
		" "
	]]);
	function Avancee($$anchor, $$props) {
		push($$props, true);
		const n =   user_derived(() => vues.combien($$props.playlist.videos));
		const texte =   user_derived(() => avancee($$props.playlist, get(n)));
		var fragment = comment();
		var node = first_child(fragment);
		var consequent_1 = ($$anchor) => {
			var span = root$9();
			var node_1 = child(span);
			var consequent = ($$anchor) => {
				Icone($$anchor, {
					nom: "coche",
					taille: 16
				});
			};
			if_block(node_1, ($$render) => {
				if (get(n) === $$props.playlist.videos.length) $$render(consequent);
			});
			var text = sibling(node_1, 1, true);
			reset(span);
			template_effect(() => set_text(text, get(texte)));
			append($$anchor, span);
		};
		if_block(node, ($$render) => {
			if (get(texte)) $$render(consequent_1);
		});
		append($$anchor, fragment);
		pop();
	}

	var root$8 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_1$7 =   from_tree([["div", { class: "ta-sonde" }]]);
	var root_2$7 =   from_tree([
		[
			"div",
			{ class: "ta-grille" },
			,
			" ",
			,
		],
		" ",
		,
	], 1);
	function Grille($$anchor, $$props) {
		push($$props, true);
		let allongee = prop($$props, "allongee", 15);
		const PAS = 60;
		let vues =   state(PAS);
		let occupe =   state(false);

		let ratee =   state(void 0);
		const p =   user_derived(() => allongee()?.id === $$props.playlist.id ? allongee() : $$props.playlist);
		const videos =   user_derived(() => recentes(get(p).videos));
		const encore =   user_derived(() => !!(get(p).suite || get(p).encore));
		async function plus() {
			if (get(occupe)) return;
			if (get(vues) < get(videos).length) {
				set(vues, get(vues) + PAS);
				return;
			}
			set(occupe, true);
			set(ratee, void 0);
			try {
				allongee(await continuer(get(p), $$props.de));
				set(vues, get(vues) + PAS);
			} catch (e) {
				set(ratee, kindOf(e), true);
			}
			set(occupe, false);
		}
		var fragment = root_2$7();
		var div = first_child(fragment);
		var node = child(div);
		each(node, 17, () => get(videos).slice(0, get(vues)), (v) => v.id, ($$anchor, v) => {
			var fragment_1 = comment();
			snippet(first_child(fragment_1), () => $$props.carte, () => get(p), () => get(v));
			append($$anchor, fragment_1);
		});
		var node_2 = sibling(node, 2);
		var consequent = ($$anchor) => {
			Fantomes($$anchor, { n: 3 });
		};
		if_block(node_2, ($$render) => {
			if (get(occupe)) $$render(consequent);
		});
		reset(div);
		var node_3 = sibling(div, 2);
		var consequent_1 = ($$anchor) => {
			var p_1 = root$8();
			var node_4 = child(p_1);
			Icone(node_4, { nom: "note" });
			var span = sibling(node_4);
			var text = child(span);
			var button = sibling(text);
			var text_1 = only_child(button, true);
			reset(span);
			reset(p_1);
			template_effect(($0, $1) => {
				set_text(text, `${$0 ?? ""} `);
				set_text(text_1, $1);
			}, [() => panne(get(ratee)), () => t("retry")]);
			delegated("click", button, () => void plus());
			append($$anchor, p_1);
		};
		var consequent_2 = ($$anchor) => {
			var fragment_3 = comment();
			key(first_child(fragment_3), () => get(vues), ($$anchor) => {
				var div_1 = root_1$7();
				attach(div_1, () => enVue(() => void plus()));
				append($$anchor, div_1);
			});
			append($$anchor, fragment_3);
		};
		if_block(node_3, ($$render) => {
			if (get(ratee)) $$render(consequent_1);
			else if (!get(occupe) && (get(vues) < get(videos).length || get(encore))) $$render(consequent_2, 1);
		});
		append($$anchor, fragment);
		pop();
	}
	delegate(["click"]);

	var root$7 =   from_tree([[
		"form",
		null,
		[
			"div",
			{ class: "ta-champ ta-champ--nu" },
			["input", {
				type: "text",
				autocomplete: "off",
				spellcheck: "false"
			}]
		],
		" ",
		[
			"button",
			{
				type: "submit",
				class: "ta-bouton"
			},
			" "
		]
	]]);
	var root_1$6 =   from_tree([
		[
			"p",
			{
				class: "ta-note",
				role: "status"
			},
			,
			[
				"span",
				null,
				" "
			]
		],
		" ",
		,
	], 1);
	var root_2$6 =   from_tree([[
		"p",
		{ role: "status" },
		" "
	]]);
	var root_3$6 =   from_tree([
		[
			"button",
			{
				type: "button",
				class: "ta-bouton ta-bouton--fort"
			},
			" "
		],
		" ",
		,
		" ",
		,
	], 1);
	var root_4$6 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_5$6 =   from_tree([[
		"li",
		null,
		,
		" ",
		[
			"div",
			null,
			[
				"strong",
				null,
				,
				" "
			],
			[
				"small",
				null,
				" "
			],
			,
		],
		" ",
		[
			"a",
			{
				class: "ta-bouton",
				target: "_blank",
				rel: "noopener"
			},
			" "
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-bouton ta-bouton--fort"
			},
			" "
		]
	]]);
	var root_6$5 =   from_tree([
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				" "
			],
			[
				"p",
				null,
				" "
			]
		],
		" ",
		["ul", { class: "ta-candidates" }]
	], 1);
	var root_7$5 =   from_tree([
		,
		,
		" ",
		,
	], 1);
	function SansLien($$anchor, $$props) {
		push($$props, true);
		const adresseCollee = ($$anchor) => {
			var form = root$7();
			var div = child(form);
			var input = child(div);
			remove_input_defaults(input);
			reset(div);
			var button = sibling(div, 2);
			var text = only_child(button, true);
			reset(form);
			template_effect(($0, $1, $2, $3) => {
				set_class(form, 1, clsx(["ta-coller", autre() && "ta-coller--gauche"]));
				set_attribute(input, "placeholder", $0);
				set_attribute(input, "aria-label", $1);
				button.disabled = $2;
				set_text(text, $3);
			}, [
				() => t(autre() ? "adresseYT" : "ouCollez"),
				() => t("adresseYT"),
				() => get(occupe) || !get(adresse).trim(),
				() => t("ajouter")
			]);
			event("submit", form, (e) => {
				e.preventDefault();
				coller();
			});
			bind_value(input, () => get(adresse), ($$value) => set(adresse, $$value));
			append($$anchor, form);
		};
		let autre = prop($$props, "autre", 3, false);
		let trouvees =   state(void 0);
		let occupe =   state(false);
		let dit =   state("");
		let adresse =   state("");
		async function chercher() {
			set(occupe, true);
			set(dit, "");
			try {
				set(trouvees, (await youtube("cherche", {
					q: `${$$props.chaine.streamer.nom} VOD`,
					lang: uiLang
				})).filter((c) => !$$props.chaine.sources.some((x) => x.id === c.id)));
				if (!get(trouvees).length) set(dit, t(autre() ? "pasDAutre" : "aucuneChaine"), true);
			} catch (e) {
				set(dit, panne(kindOf(e)), true);
			}
			set(occupe, false);
		}
		user_effect(() => {
			if (autre()) untrack(() => void chercher());
		});
		const retenir = async (s) => {
			ajouterLien($$props.chaine.login, s);
			await $$props.chaine.ouvrir();
		};
		async function coller() {
			set(occupe, true);
			const r = await verifier(get(adresse));
			set(occupe, false);
			if ("erreur" in r) set(dit, r.erreur, true);
			else await retenir({
				...r.source,
				origine: "vous"
			});
		}
		var fragment = root_7$5();
		var node = first_child(fragment);
		var consequent = ($$anchor) => {
			var fragment_1 = root_1$6();
			var p = first_child(fragment_1);
			var node_1 = child(p);
			Icone(node_1, { nom: "note" });
			var text_1 = only_child(sibling(node_1), true);
			reset(p);
			var node_2 = sibling(p, 2);
			adresseCollee(node_2);
			template_effect(($0) => set_text(text_1, $0), [() => get(occupe) ? t("rechercheYT") : get(dit) || t("choisissez")]);
			append($$anchor, fragment_1);
		};
		var alternate = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("aucuneArchive"));
				let $1 =   user_derived(() => t($$props.chaine.streamer.liens.length ? "sansRediff" : "sansLien", { nom: $$props.chaine.streamer.nom }));
				Vide($$anchor, {
					get titre() {
						return get($0);
					},
					get texte() {
						return get($1);
					},
					children: ($$anchor, $$slotProps) => {
						var fragment_3 = root_3$6();
						var button_1 = first_child(fragment_3);
						var text_2 = only_child(button_1, true);
						var node_3 = sibling(button_1, 2);
						adresseCollee(node_3);
						var node_4 = sibling(node_3, 2);
						var consequent_1 = ($$anchor) => {
							var p_1 = root_2$6();
							var text_3 = only_child(p_1, true);
							template_effect(() => set_text(text_3, get(dit)));
							append($$anchor, p_1);
						};
						if_block(node_4, ($$render) => {
							if (get(dit)) $$render(consequent_1);
						});
						template_effect(($0) => {
							button_1.disabled = get(occupe);
							set_text(text_2, $0);
						}, [() => t("chercherYT")]);
						delegated("click", button_1, chercher);
						append($$anchor, fragment_3);
					},
					$$slots: { default: true }
				});
			}
		};
		if_block(node, ($$render) => {
			if (autre()) $$render(consequent);
			else $$render(alternate, -1);
		});
		var node_5 = sibling(node, 2);
		var consequent_3 = ($$anchor) => {
			var fragment_4 = root_6$5();
			var div_1 = first_child(fragment_4);
			var h2 = child(div_1);
			var text_4 = only_child(h2, true);
			var text_5 = only_child(sibling(h2), true);
			reset(div_1);
			var ul = sibling(div_1, 2);
			each(ul, 21, () => get(trouvees), (c) => c.id, ($$anchor, c) => {
				var li = root_5$6();
				var node_6 = child(li);
				{
					let $0 =   user_derived(() => get(c).avatar ?? "");
					Avatar(node_6, {
						get src() {
							return get($0);
						},
						get nom() {
							return get(c).titre;
						},
						taille: 56
					});
				}
				var div_2 = sibling(node_6, 2);
				var strong = child(div_2);
				var node_7 = child(strong);
				Youtube(node_7, {});
				var text_6 = sibling(node_7, 1, true);
				reset(strong);
				var small = sibling(strong);
				var text_7 = only_child(small, true);
				var node_8 = sibling(small);
				var consequent_2 = ($$anchor) => {
					var p_3 = root_4$6();
					var text_8 = only_child(p_3, true);
					template_effect(() => set_text(text_8, get(c).description));
					append($$anchor, p_3);
				};
				if_block(node_8, ($$render) => {
					if (get(c).description) $$render(consequent_2);
				});
				reset(div_2);
				var a = sibling(div_2, 2);
				var text_9 = only_child(a, true);
				var button_2 = sibling(a, 2);
				var text_10 = only_child(button_2, true);
				reset(li);
				template_effect(($0, $1, $2) => {
					set_text(text_6, get(c).titre);
					set_text(text_7, $0);
					set_attribute(a, "href", `https://www.youtube.com/channel/${get(c).id ?? ""}`);
					set_text(text_9, $1);
					set_text(text_10, $2);
				}, [
					() => [get(c).pseudo, get(c).abonnes].filter(Boolean).join(" · "),
					() => t("voir"),
					() => t("cestElle")
				]);
				delegated("click", button_2, () => retenir({
					genre: "chaine",
					id: get(c).id,
					titre: get(c).titre,
					origine: "confirmee",
					vod: true
				}));
				append($$anchor, li);
			});
			reset(ul);
			template_effect(($0, $1) => {
				set_text(text_4, $0);
				set_text(text_5, $1);
			}, [() => t("bonneChaine"), () => t("sansAccord")]);
			append($$anchor, fragment_4);
		};
		if_block(node_5, ($$render) => {
			if (get(trouvees)?.length) $$render(consequent_3);
		});
		append($$anchor, fragment);
		pop();
	}
	delegate(["click"]);

	var root$6 =   from_tree([[
		"svg",
		{
			class: "ta-verifie",
			viewBox: "0 0 16 16",
			role: "img"
		},
		["path", {
			fill: "currentColor",
			"fill-rule": "evenodd",
			d: "M12.5 3.5 8 2 3.5 3.5 2 8l1.500 4.500L8 14l4.500-1.500L14 8l-1.500-4.500ZM7 11l4.500-4.500L10 5 7 8 5.500 6.500 4 8l3 3Z"
		}]
	]], 4);
	function Verifie($$anchor, $$props) {
		push($$props, true);
		let taille = prop($$props, "taille", 3, 16);
		var svg = root$6();
		template_effect(($0) => {
			set_attribute(svg, "width", taille());
			set_attribute(svg, "height", taille());
			set_attribute(svg, "aria-label", $0);
		}, [() => t("partenaire")]);
		append($$anchor, svg);
		pop();
	}

	var quand = ($$anchor, p = noop) => {
		const jour =   user_derived(() => p().quand ? t(p().id.startsWith("UU") ? "derniereTete" : "majTete", { quand: p().quand() }) : "");
		var p_1 = root$5();
		var text = only_child(p_1, true);
		template_effect(($0) => set_text(text, $0), [() => [get(jour), avancee(p(), vues.combien(p().videos)) ? "" : combien(p())].filter(Boolean).join(" · ")]);
		append($$anchor, p_1);
	};
	var root$5 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_1$5 =   from_tree([
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				" "
			],
			,
			[
				"a",
				null,
				,
				" "
			],
			" ",
			,
		],
		" ",
		,
	], 1);
	var root_2$5 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_3$5 =   from_tree([[
		"a",
		{
			class: "ta-bouton",
			target: "_blank",
			rel: "noopener"
		},
		,
		" "
	]]);
	var root_4$5 =   from_tree([
		[
			"a",
			null,
			,
		],
		" ",
		[
			"div",
			{ class: "ta-entete-texte" },
			[
				"h1",
				null,
				[
					"a",
					null,
					" "
				],
				,
			],
			" ",
			,
		],
		" ",
		[
			"div",
			{ class: "ta-entete-gestes" },
			,
			" ",
			[
				"a",
				{ class: "ta-bouton" },
				" "
			]
		]
	], 1);
	var root_5$5 =   from_tree([["span", { class: "ta-fantome-rond" }]]);
	var root_6$4 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_7$4 =   from_tree([[
		"option",
		null,
		" "
	]]);
	var root_8$4 =   from_tree([[
		"option",
		null,
		" "
	]]);
	var root_9$4 =   from_tree([[
		"label",
		{ class: "ta-tri" },
		" ",
		[
			"span",
			{ class: "ta-liste" },
			[
				"select",
				null,
				[
					"option",
					null,
					" "
				],
				,
				,
			],
			,
		]
	]]);
	var root_10$3 =   from_tree([[
		"option",
		null,
		" "
	]]);
	var root_11$2 =   from_tree([[
		"label",
		{ class: "ta-tri" },
		" ",
		[
			"span",
			{ class: "ta-liste" },
			["select"],
			,
		]
	]]);
	var root_12$2 =   from_tree([[
		"p",
		{
			class: "ta-aide",
			role: "status"
		},
		" "
	]]);
	var root_13$2 =   from_tree([[
		"p",
		{ class: "ta-note" },
		,
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_14$2 =   from_tree([[
		"div",
		{ class: "ta-grille" },
		,
	]]);
	var root_15$2 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_16$2 =   from_tree([[
		"a",
		null,
		" "
	]]);
	var root_17$2 =   from_tree([[
		"section",
		{ class: "ta-rayon" },
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				[
					"a",
					null,
					" "
				]
			],
			,
			" ",
			[
				"a",
				null,
				,
				" "
			],
			" ",
			,
		],
		" ",
		,
	]]);
	var root_18$2 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_19$2 =   from_tree([["div", { class: "ta-sonde" }]]);
	var root_20$2 =   from_tree([
		[
			"section",
			{
				class: "ta-rayon",
				"aria-hidden": "true"
			},
			[
				"div",
				{ class: "ta-etagere-tete ta-fantome-tete" },
				["span"],
				["i"]
			],
			[
				"div",
				{ class: "ta-piste" },
				,
			]
		],
		" ",
		,
	], 1);
	var root_21$2 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_22$1 =   from_tree([
		,
		,
		" ",
		,
		" ",
		,
	], 1);
	var root_23$1 =   from_tree([
		[
			"div",
			{ class: "ta-barre ta-barre--chaine" },
			,
			" ",
			,
			" ",
			,
		],
		" ",
		,
		" ",
		,
		" ",
		,
	], 1);
	var root_24$1 =   from_tree([
		[
			"header",
			{ class: "ta-entete" },
			,
		],
		" ",
		[
			"div",
			{ class: "ta-onglets-place ta-onglets-place--chaine" },
			,
		],
		" ",
		,
	], 1);
	function Chaine($$anchor, $$props) {
		push($$props, true);
		const

		carte = ($$anchor, p = noop, v = noop) => {
			{
				let $0 =   user_derived(() => quandVideo(v()));
				CarteVideo($$anchor, {
					get streamer() {
						return get(s);
					},
					get chaine() {
						return get(yt).titre;
					},
					get video() {
						return v();
					},
					get liste() {
						return p().id;
					},
					get bas() {
						return get($0);
					}
				});
			}
		};
		const tout = ($$anchor, tete = noop) => {
			const p =   user_derived(() => get(deroulee)?.id === tete().id ? get(deroulee) : tete());
			var fragment_1 = root_1$5();
			var div = first_child(fragment_1);
			var h2 = child(div);
			var text_1 = only_child(h2, true);
			var node = sibling(h2);
			Avancee(node, { get playlist() {
				return get(p);
			} });
			var a = sibling(node);
			attribute_effect(a, ($0) => ({
				class: "ta-lien ta-tout-lire",
				...$0
			}), [() => lien(premiere(get(p)))]);
			var node_1 = child(a);
			Icone(node_1, {
				nom: "lire",
				taille: 14
			});
			var text_2 = sibling(node_1, 1, true);
			reset(a);
			quand(sibling(a, 2), () => get(p));
			reset(div);
			Grille(sibling(div, 2), {
				get playlist() {
					return tete();
				},
				get de() {
					return get(yt);
				},
				get carte() {
					return carte;
				},
				get allongee() {
					return get(deroulee);
				},
				set allongee($$value) {
					set(deroulee, $$value);
				}
			});
			template_effect(($0, $1) => {
				set_text(text_1, $0);
				set_text(text_2, $1);
			}, [() => nomListe(get(p)), () => t("toutLire")]);
			append($$anchor, fragment_1);
		};
		const s =   user_derived(() => $$props.chaine.streamer);
		const yt =   user_derived(() => $$props.chaine.yt);
		let mot =   state("");
		let precise =   state(void 0);
		let deroulee =   state(void 0);
		let cherchePrecise =   state(false);
		let muette =   state(void 0);
		let essai =   state(0);
		let autre =   state(false);
		let pour;
		const sansVod =   user_derived(() => !$$props.liste && $$props.chaine.etat === "pret" && !!$$props.chaine.source?.partielle && !$$props.chaine.sources.some((x) => x.vod));
		const proposees =   user_derived(() => [...$$props.chaine.annoncees, ...get(precise) && !$$props.chaine.annoncees.some((x) => x.id === get(precise).id) ? [get(precise)] : []].filter((x) => !estToutes(x.id)));
		const entiere =   user_derived(() => get(precise) ?? ($$props.liste ? void 0 : $$props.chaine.toutes));
		user_effect(() => {
			get(essai), $$props.chaine.relue;
			if (pour !== $$props.liste || untrack(() => get(muette))) set(precise, void 0);
			pour = $$props.liste;
			set(cherchePrecise, false);
			set(muette, void 0);
			if (!$$props.liste || $$props.chaine.etat !== "pret") return;
			let vivant = true;
			set(cherchePrecise, untrack(() => !get(precise)), true);
			untrack(() => $$props.chaine.trouver($$props.liste)).then((p) => {
				if (vivant) set(precise, p);
			}, (e) => {
				if (vivant) set(muette, kindOf(e), true);
			}).finally(() => {
				if (vivant) set(cherchePrecise, false);
			});
			return () => {
				vivant = false;
			};
		});

		let demande =   state(void 0);
		const charge =   user_derived(() => $$props.chaine.etat === "charge" || get(cherchePrecise));
		const attendue =   user_derived(() => get(charge) && get(demande)?.login === $$props.chaine.login ? get(demande).mot : "");
		const prononce = () => {
			set(demande, {
				login: $$props.chaine.login,
				mot: get(mot).trim()
			});
		};
		user_effect(() => {
			if (!get(demande) || get(charge)) return;
			const { login, mot } = get(demande);
			untrack(() => {
				set(demande, void 0);
				if (mot && login === $$props.chaine.login) fouiller(mot);
			});
		});
		const fouiller = (mot) => {
			if (!get(yt)) return;
			if (get(entiere)) fouillerListe($$props.chaine.login, get(entiere).id, nomListe(get(entiere)), mot);
			else if (get(yt).partielle && $$props.chaine.annoncees.length === 1) fouillerListe($$props.chaine.login, $$props.chaine.annoncees[0].id, nomListe($$props.chaine.annoncees[0]), mot);
			else if (get(yt).partielle) {
				const { login, annoncees, playlists } = $$props.chaine;
				const listes = annoncees.map((p) => ({
					login,
					de: get(yt),
					playlist: playlists.find((x) => x.id === p.id) ?? p
				}));
				fouillerPlusieurs({
					titre: get(yt).titre,
					playlists: () => listes
				}, mot);
			} else fouillerChaine($$props.chaine.login, get(yt).id, get(yt).titre, mot);
		};
		const premiere = (p) => ({
			vue: "lecture",
			login: $$props.chaine.login,
			liste: p.id,
			video: p.videos[0].id
		});
		const TOUTES = "UU";
		const choisirListe = (id) => {
			chemin.aller({
				vue: "chaine",
				login: $$props.chaine.login,
				liste: id === TOUTES ? `UU${get(yt).id.slice(2)}` : id || void 0
			});
		};
		const twitch = (suite) => `https://www.twitch.tv/${$$props.chaine.login}${suite}`;
		var fragment_2 = comment();
		var node_4 = first_child(fragment_2);
		var consequent = ($$anchor) => {
			{
				let $0 =   user_derived(() => t("chaineInconnue"));
				Vide($$anchor, { get titre() {
					return get($0);
				} });
			}
		};
		var alternate_4 = ($$anchor) => {
			var fragment_4 = root_24$1();
			var header = first_child(fragment_4);
			var node_5 = child(header);
			var consequent_4 = ($$anchor) => {
				var fragment_5 = root_4$5();
				var a_1 = first_child(fragment_5);
				Avatar(child(a_1), {
					get src() {
						return get(s).avatar;
					},
					get nom() {
						return get(s).nom;
					},
					taille: 64
				});
				reset(a_1);
				var div_1 = sibling(a_1, 2);
				var h1 = child(div_1);
				var a_2 = child(h1);
				var text_3 = only_child(a_2, true);
				var node_7 = sibling(a_2);
				var consequent_1 = ($$anchor) => {
					Verifie($$anchor, { taille: 20 });
				};
				if_block(node_7, ($$render) => {
					if (get(s).partenaire) $$render(consequent_1);
				});
				reset(h1);
				var node_8 = sibling(h1, 2);
				var consequent_2 = ($$anchor) => {
					var p_2 = root_2$5();
					var text_4 = only_child(p_2, true);
					template_effect(($0) => set_text(text_4, $0), [() => t("followers", { n: abrege(get(s).followers) })]);
					append($$anchor, p_2);
				};
				if_block(node_8, ($$render) => {
					if (get(s).followers !== void 0) $$render(consequent_2);
				});
				reset(div_1);
				var div_2 = sibling(div_1, 2);
				var node_9 = child(div_2);
				var consequent_3 = ($$anchor) => {
					var a_3 = root_3$5();
					var node_10 = child(a_3);
					Youtube(node_10, {});
					var text_5 = sibling(node_10, 1, true);
					reset(a_3);
					template_effect(($0) => {
						set_attribute(a_3, "href", $0);
						set_text(text_5, get(yt).titre || "YouTube");
					}, [() => surYoutube({ chaine: get(yt).id })]);
					append($$anchor, a_3);
				};
				if_block(node_9, ($$render) => {
					if (get(yt)?.id) $$render(consequent_3);
				});
				var a_4 = sibling(node_9, 2);
				var text_6 = only_child(a_4, true);
				reset(div_2);
				template_effect(($0, $1, $2, $3, $4) => {
					set_attribute(a_1, "href", $0);
					set_attribute(a_1, "aria-label", $1);
					set_attribute(a_2, "href", $2);
					set_text(text_3, get(s).nom);
					set_attribute(a_4, "href", $3);
					set_text(text_6, $4);
				}, [
					() => twitch(""),
					() => t("pageTwitch", { nom: get(s).nom }),
					() => twitch(""),
					() => twitch(""),
					() => t($$props.chaine.enLive ? "regarderLive" : "voirChaine")
				]);
				append($$anchor, fragment_5);
			};
			var alternate = ($$anchor) => {
				append($$anchor, root_5$5());
			};
			if_block(node_5, ($$render) => {
				if (get(s)) $$render(consequent_4);
				else $$render(alternate, -1);
			});
			reset(header);
			var div_3 = sibling(header, 2);
			var node_11 = child(div_3);
			{
				let $0 =   user_derived(() => t("navChaine"));
				let $1 =   user_derived(() => [
					{
						nom: t("navAccueil"),
						href: twitch("/home")
					},
					{
						nom: t("navBio"),
						href: twitch("/about")
					},
					{
						nom: t("navClips"),
						href: twitch("/clips")
					},
					{
						nom: t("navVideos"),
						href: twitch("/videos")
					},
					{
						nom: t("archives"),
						...lien({
							vue: "chaine",
							login: $$props.chaine.login
						}),
						clic: lien({
							vue: "chaine",
							login: $$props.chaine.login
						}).onclick,
						actif: true
					},
					{
						nom: t("navProgramme"),
						href: twitch("/schedule")
					},
					{
						nom: t("navChat"),
						href: twitch("/chat"),
						dehors: true
					}
				]);
				Onglets(node_11, {
					get nom() {
						return get($0);
					},
					get onglets() {
						return get($1);
					}
				});
			}
			reset(div_3);
			var node_12 = sibling(div_3, 2);
			var consequent_6 = ($$anchor) => {
				var fragment_7 = comment();
				var node_13 = first_child(fragment_7);
				var consequent_5 = ($$anchor) => {
					SansLien($$anchor, { get chaine() {
						return $$props.chaine;
					} });
				};
				if_block(node_13, ($$render) => {
					if (get(s)) $$render(consequent_5);
				});
				append($$anchor, fragment_7);
			};
			var consequent_7 = ($$anchor) => {
				{
					let $0 =   user_derived(() => t("illisibles"));
					let $1 =   user_derived(() => panne($$props.chaine.panne ?? "retry"));
					Vide($$anchor, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var button = root_6$4();
							var text_7 = only_child(button, true);
							template_effect(($0) => set_text(text_7, $0), [() => t("retry")]);
							delegated("click", button, () => $$props.chaine.ouvrir());
							append($$anchor, button);
						},
						$$slots: { default: true }
					});
				}
			};
			var alternate_3 = ($$anchor) => {
				var fragment_10 = root_23$1();
				var div_4 = first_child(fragment_10);
				var node_14 = child(div_4);
				var consequent_9 = ($$anchor) => {
					var label = root_9$4();
					var text_8 = child(label);
					var span_1 = sibling(text_8);
					var select = child(span_1);
					var option = child(select);
					var text_9 = only_child(option, true);
					option.value = option.__value = "";
					var node_15 = sibling(option);
					each(node_15, 17, () => get(proposees), (p) => p.id, ($$anchor, p) => {
						var option_1 = root_7$4();
						var text_10 = only_child(option_1, true);
						var option_1_value = {};
						template_effect(($0) => {
							set_text(text_10, $0);
							if (option_1_value !== (option_1_value = get(p).id)) option_1.value = (option_1.__value = option_1_value) ?? "";
						}, [() => nomListe(get(p))]);
						append($$anchor, option_1);
					});
					var node_16 = sibling(node_15);
					var consequent_8 = ($$anchor) => {
						var option_2 = root_8$4();
						var text_11 = only_child(option_2, true);
						option_2.value = option_2.__value = TOUTES;
						template_effect(($0) => set_text(text_11, $0), [() => t("toutesVideos")]);
						append($$anchor, option_2);
					};
					if_block(node_16, ($$render) => {
						if (get(yt)?.id && !get(yt).partielle) $$render(consequent_8);
					});
					reset(select);
					var select_value;
					init_select(select);
					Icone(sibling(select), { nom: "chevron" });
					reset(span_1);
					reset(label);
					template_effect(($0, $1, $2) => {
						set_text(text_8, `${$0 ?? ""} `);
						set_text(text_9, $1);
						if (select_value !== (select_value = $2)) select.value = (select.__value = select_value) ?? "", select_option(select, select_value);
					}, [
						() => t("filtrerPar"),
						() => t("playlists"),
						() => $$props.liste && estToutes($$props.liste) ? TOUTES : $$props.liste ?? ""
					]);
					delegated("change", select, (e) => choisirListe(e.currentTarget.value));
					append($$anchor, label);
				};
				if_block(node_14, ($$render) => {
					if ($$props.chaine.annoncees.length || $$props.chaine.etat === "charge") $$render(consequent_9);
				});
				var node_18 = sibling(node_14, 2);
				{
					let $0 =   user_derived(() => t(get(precise) && !estToutes(get(precise).id) ? "champListe" : "champChaine"));
					Champ(node_18, {
						get texte() {
							return get($0);
						},
						large: 320,
						entree: prononce,
						get valeur() {
							return get(mot);
						},
						set valeur($$value) {
							set(mot, $$value, true);
						}
					});
				}
				var node_19 = sibling(node_18, 2);
				var consequent_10 = ($$anchor) => {
					var label_1 = root_11$2();
					var text_12 = child(label_1);
					var span_2 = sibling(text_12);
					var select_1 = child(span_2);
					each(select_1, 23, () => $$props.chaine.sources, (x) => x.id, ($$anchor, x, i) => {
						var option_3 = root_10$3();
						var text_13 = only_child(option_3, true);
						var option_3_value = {};
						template_effect(($0) => {
							set_text(text_13, $0);
							if (option_3_value !== (option_3_value = get(x).id)) option_3.value = (option_3.__value = option_3_value) ?? "";
						}, [() => get(x).titre || t(get(x).genre === "playlist" ? "playlistNo" : "chaineNo", { i: get(i) + 1 })]);
						append($$anchor, option_3);
					});
					reset(select_1);
					var select_1_value;
					init_select(select_1);
					Icone(sibling(select_1), { nom: "chevron" });
					reset(span_2);
					reset(label_1);
					template_effect(($0) => {
						set_text(text_12, `${$0 ?? ""} `);
						if (select_1_value !== (select_1_value = $$props.chaine.source?.id)) select_1.value = (select_1.__value = select_1_value) ?? "", select_option(select_1, select_1_value);
					}, [() => t("chaineYoutube")]);
					delegated("change", select_1, (e) => changerSource($$props.chaine, e.currentTarget.value));
					append($$anchor, label_1);
				};
				if_block(node_19, ($$render) => {
					if ($$props.chaine.sources.length > 1) $$render(consequent_10);
				});
				reset(div_4);
				var node_21 = sibling(div_4, 2);
				var consequent_11 = ($$anchor) => {
					var p_3 = root_12$2();
					var text_14 = only_child(p_3, true);
					template_effect(($0) => set_text(text_14, $0), [() => t("attendue", { mot: get(attendue) })]);
					append($$anchor, p_3);
				};
				if_block(node_21, ($$render) => {
					if (get(attendue)) $$render(consequent_11);
				});
				var node_22 = sibling(node_21, 2);
				var consequent_12 = ($$anchor) => {
					var p_4 = root_13$2();
					var node_23 = child(p_4);
					Icone(node_23, { nom: "note" });
					var span_3 = sibling(node_23);
					var text_15 = child(span_3);
					var button_1 = sibling(text_15);
					var text_16 = only_child(button_1, true);
					reset(span_3);
					reset(p_4);
					template_effect(($0, $1) => {
						set_text(text_15, `${$0 ?? ""} `);
						set_text(text_16, $1);
					}, [() => t("sansVod"), () => t("chercherVod")]);
					delegated("click", button_1, () => set(autre, true));
					append($$anchor, p_4);
				};
				var consequent_13 = ($$anchor) => {
					SansLien($$anchor, {
						get chaine() {
							return $$props.chaine;
						},
						autre: true
					});
				};
				if_block(node_22, ($$render) => {
					if (get(sansVod) && !get(autre)) $$render(consequent_12);
					else if (get(sansVod)) $$render(consequent_13, 1);
				});
				var node_24 = sibling(node_22, 2);
				var consequent_17 = ($$anchor) => {
					var fragment_12 = comment();
					var node_25 = first_child(fragment_12);
					var consequent_14 = ($$anchor) => {
						tout($$anchor, () => get(precise));
					};
					var consequent_15 = ($$anchor) => {
						var div_5 = root_14$2();
						Fantomes(child(div_5), { n: 6 });
						reset(div_5);
						append($$anchor, div_5);
					};
					var consequent_16 = ($$anchor) => {
						{
							let $0 =   user_derived(() => t("illisibles"));
							let $1 =   user_derived(() => panne(get(muette)));
							Vide($$anchor, {
								get titre() {
									return get($0);
								},
								get texte() {
									return get($1);
								},
								children: ($$anchor, $$slotProps) => {
									var button_2 = root_15$2();
									var text_17 = only_child(button_2, true);
									template_effect(($0) => set_text(text_17, $0), [() => t("retry")]);
									delegated("click", button_2, () => update(essai));
									append($$anchor, button_2);
								},
								$$slots: { default: true }
							});
						}
					};
					var alternate_1 = ($$anchor) => {
						{
							let $0 =   user_derived(() => t("listePartie"));
							let $1 =   user_derived(() => panne("missing"));
							Vide($$anchor, {
								get titre() {
									return get($0);
								},
								get texte() {
									return get($1);
								},
								children: ($$anchor, $$slotProps) => {
									var a_5 = root_16$2();
									attribute_effect(a_5, ($0) => ({
										class: "ta-bouton",
										...$0
									}), [() => lien({
										vue: "chaine",
										login: $$props.chaine.login
									})]);
									var text_18 = only_child(a_5, true);
									template_effect(($0) => set_text(text_18, $0), [() => t("autresPlaylists")]);
									append($$anchor, a_5);
								},
								$$slots: { default: true }
							});
						}
					};
					if_block(node_25, ($$render) => {
						if (get(precise)) $$render(consequent_14);
						else if (get(cherchePrecise) || $$props.chaine.etat === "charge") $$render(consequent_15, 1);
						else if (get(muette) && get(muette) !== "missing") $$render(consequent_16, 2);
						else $$render(alternate_1, -1);
					});
					append($$anchor, fragment_12);
				};
				var alternate_2 = ($$anchor) => {
					var fragment_16 = root_22$1();
					var node_27 = first_child(fragment_16);
					var consequent_18 = ($$anchor) => {
						tout($$anchor, () => $$props.chaine.toutes);
					};
					if_block(node_27, ($$render) => {
						if ($$props.chaine.toutes) $$render(consequent_18);
					});
					var node_28 = sibling(node_27, 2);
					each(node_28, 17, () => $$props.chaine.playlists, (p) => p.id, ($$anchor, p) => {
						var section = root_17$2();
						var div_6 = child(section);
						var h2_1 = child(div_6);
						var a_6 = child(h2_1);
						attribute_effect(a_6, ($0) => ({ ...$0 }), [() => lien({
							vue: "chaine",
							login: $$props.chaine.login,
							liste: get(p).id
						})]);
						var text_19 = only_child(a_6, true);
						reset(h2_1);
						var node_29 = sibling(h2_1);
						Avancee(node_29, { get playlist() {
							return get(p);
						} });
						var a_7 = sibling(node_29, 2);
						attribute_effect(a_7, ($0) => ({
							class: "ta-lien ta-tout-lire",
							...$0
						}), [() => lien(premiere(get(p)))]);
						var node_30 = child(a_7);
						Icone(node_30, {
							nom: "lire",
							taille: 14
						});
						var text_20 = sibling(node_30, 1, true);
						reset(a_7);
						quand(sibling(a_7, 2), () => get(p));
						reset(div_6);
						var node_32 = sibling(div_6, 2);
						{
							let $0 =   user_derived(() => nomListe(get(p)));
							Etagere(node_32, {
								get nom() {
									return get($0);
								},
								children: ($$anchor, $$slotProps) => {
									var fragment_18 = comment();
									each(first_child(fragment_18), 17, () => recentes(get(p).videos).slice(0, 30), (v) => v.id, ($$anchor, v) => {
										carte($$anchor, () => get(p), () => get(v));
									});
									append($$anchor, fragment_18);
								},
								$$slots: { default: true }
							});
						}
						reset(section);
						template_effect(($0, $1) => {
							set_text(text_19, $0);
							set_text(text_20, $1);
						}, [() => nomListe(get(p)), () => t("toutLire")]);
						append($$anchor, section);
					});
					var node_34 = sibling(node_28, 2);
					var consequent_19 = ($$anchor) => {
						var p_5 = root_18$2();
						var node_35 = child(p_5);
						Icone(node_35, { nom: "note" });
						var span_4 = sibling(node_35);
						var text_21 = child(span_4);
						var button_3 = sibling(text_21);
						var text_22 = only_child(button_3, true);
						reset(span_4);
						reset(p_5);
						template_effect(($0, $1, $2) => {
							set_text(text_21, `${$0 ?? ""} ${$1 ?? ""} `);
							set_text(text_22, $2);
						}, [
							() => t("ratees", { n: $$props.chaine.ratees.length }),
							() => panne($$props.chaine.panne ?? "retry"),
							() => t("retry")
						]);
						delegated("click", button_3, () => $$props.chaine.reprendre());
						append($$anchor, p_5);
					};
					var consequent_21 = ($$anchor) => {
						var fragment_20 = root_20$2();
						var section_1 = first_child(fragment_20);
						var div_7 = sibling(child(section_1));
						Fantomes(child(div_7), { n: 4 });
						reset(div_7);
						reset(section_1);
						var node_37 = sibling(section_1, 2);
						var consequent_20 = ($$anchor) => {
							var div_8 = root_19$2();
							attach(div_8, () => enVue(() => void $$props.chaine.suite(4)));
							append($$anchor, div_8);
						};
						if_block(node_37, ($$render) => {
							if ($$props.chaine.etat === "pret") $$render(consequent_20);
						});
						append($$anchor, fragment_20);
					};
					var consequent_22 = ($$anchor) => {
						{
							let $0 =   user_derived(() => t("sansArchive"));
							let $1 =   user_derived(() => $$props.chaine.panne ? panne($$props.chaine.panne) : t("sansLongue"));
							Vide($$anchor, {
								get titre() {
									return get($0);
								},
								get texte() {
									return get($1);
								},
								children: ($$anchor, $$slotProps) => {
									var button_4 = root_21$2();
									var text_23 = only_child(button_4, true);
									template_effect(($0) => set_text(text_23, $0), [() => t("retry")]);
									delegated("click", button_4, () => reprendre($$props.chaine));
									append($$anchor, button_4);
								},
								$$slots: { default: true }
							});
						}
					};
					if_block(node_34, ($$render) => {
						if ($$props.chaine.ratees.length && !$$props.chaine.occupe && ($$props.chaine.arret || !$$props.chaine.reste)) $$render(consequent_19);
						else if ($$props.chaine.etat === "charge" || $$props.chaine.reste || $$props.chaine.occupe) $$render(consequent_21, 1);
						else if (!$$props.chaine.playlists.length && !$$props.chaine.toutes) $$render(consequent_22, 2);
					});
					append($$anchor, fragment_16);
				};
				if_block(node_24, ($$render) => {
					if ($$props.liste) $$render(consequent_17);
					else $$render(alternate_2, -1);
				});
				append($$anchor, fragment_10);
			};
			if_block(node_12, ($$render) => {
				if ($$props.chaine.etat === "sansSource") $$render(consequent_6);
				else if ($$props.chaine.etat === "panne") $$render(consequent_7, 1);
				else $$render(alternate_3, -1);
			});
			append($$anchor, fragment_4);
		};
		if_block(node_4, ($$render) => {
			if ($$props.chaine.etat === "inconnu") $$render(consequent);
			else $$render(alternate_4, -1);
		});
		append($$anchor, fragment_2);
		pop();
	}
	delegate(["click", "change"]);

	var CLE$2 = "tse:archives:annee";

	var PAS$1 = 3e4, ARRET = 5e3;
	var objet = (x) => x && typeof x === "object" && !Array.isArray(x) ? x : {};
	var plus = (o, cle, n) => {
		o[cle] = (Number.isFinite(o[cle]) ? o[cle] : 0) + n;
	};
	var Annee = class {

		qui;
		avant = -1;
		le = 0;
		attend = 0;
		constructor() {
			window.addEventListener("pagehide", () => this.quitter());
		}

		suivre(f, t) {
			if (f.id !== this.qui?.id) {
				this.quitter();
				this.avant = -1;
			}
			const pas = t - this.avant, ecoule = Date.now() - this.le;
			if (this.avant >= 0 && pas > 0 && pas < 4 && ecoule < ARRET) this.attend += ecoule;
			this.qui = f;
			this.avant = t;
			this.le = Date.now();
			if (this.attend >= PAS$1) this.quitter();
		}

		quitter() {
			const { qui, attend } = this;
			this.attend = 0;
			if (qui && attend) this.noter(qui, (m) => plus(m.t, qui.login, Math.round(attend / 1e3)));
		}

		finir(f, duree) {
			this.noter(f, (m) => {
				plus(m.finies, f.login, 1);
				if (duree && duree > (m.longue?.duree ?? 0)) m.longue = {
					titre: f.titre,
					login: f.login,
					duree
				};
			});
		}

		noter(f, changer) {
			const lu = lireTable(CLE$2), tous = objet(lu.mois);
			const d =   new Date(), cle = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
			const m = {
				t: objet(tous[cle]?.t),
				finies: objet(tous[cle]?.finies),
				longue: tous[cle]?.longue
			};
			changer(m);
			const mois = Object.fromEntries(Object.entries({
				...tous,
				[cle]: m
			}).sort(([a], [b]) => a < b ? -1 : 1).slice(-12));
			ecrire$1(CLE$2, {
				noms: {
					...objet(lu.noms),
					[f.login]: f.nom
				},
				mois
			});
		}
	};
	var annee = new Annee();

	var PAS = 30, AVANT$2 = 45, APRES$1 = 75, MEME = 1.5, FIDELES = 12, TENU = 6;

	var TROU = 20;

	var MARGE = 600;

	var trios = ({ starts, texts }) => {
		const out =   new Map();
		texts.forEach((texte, i) => {
			const m = words(normalize(texte.replace(/\[[^\]]*\]/g, " ")));
			for (let k = 0; k + 2 < m.length; k++) {
				const cle = `${m[k]} ${m[k + 1]} ${m[k + 2]}`;
				out.set(cle, out.has(cle) ? -1 : starts[i]);
			}
		});
		return out;
	};

	var milieu = (l) => l.map(({ d }) => d).sort((x, y) => x - y)[l.length >> 1];

	function caler(a, b) {
		const la = trios(b), rencontres = [];
		for (const [cle, t] of trios(a)) {
			const u = la.get(cle);
			if (t >= 0 && u !== void 0 && u >= 0) rencontres.push({
				t,
				d: u - t
			});
		}
		if (!rencontres.length) return [];
		rencontres.sort((x, y) => x.t - y.t);
		const suites = [];
		for (let m = rencontres[0].t; m <= rencontres.at(-1).t + PAS; m += PAS) {
			const pres = rencontres.filter(({ t }) => t >= m - AVANT$2 && t < m + APRES$1);
			const e = pres.map(({ d }) => pres.filter((x) => Math.abs(x.d - d) <= MEME)).reduce((x, y) => y.length > x.length ? y : x, []);
			if (e.length < FIDELES) continue;
			const ecart = milieu(e), derniere = suites.at(-1);
			if (derniere && Math.abs(derniere.ecart - ecart) <= MEME) {
				derniere.l.push(...e);
				derniere.n++;
			} else suites.push({
				ecart,
				l: e,
				n: 1
			});
		}
		const groupes = [];
		for (const { l } of suites.filter((x) => x.n >= TENU)) {
			const avant = groupes.at(-1);
			if (avant && Math.abs(milieu(avant) - milieu(l)) <= MEME) avant.push(...l);
			else groupes.push(l);
		}
		const troncons = groupes.map((l) => ({
			de: l[0].t,
			a: l.reduce((n, x) => Math.max(n, x.t), 0),
			ecart: milieu(l)
		}));
		troncons.forEach((x, i) => {
			const s = troncons[i + 1];
			if (!s) return;
			if (s.de - x.a <= TROU) x.a = s.de = (x.a + s.de) / 2;
		});
		if (troncons.length) {
			troncons[0].de = Math.max(0, troncons[0].de - MARGE);
			troncons.at(-1).a += MARGE;
		}
		return troncons;
	}

	function ailleurs(l, t, duree = 1e400) {
		const x = l.find((s) => t >= s.de && t <= s.a), u = x && t + x.ecart;
		return u !== void 0 && u >= 0 && u < duree ? u : void 0;
	}

	var FENETRE = 14 * JOUR$4;
	var ESSAIS = 5, COURTE = 600;
	var COMMUN = 120;
	var PARTENAIRES = 3;
	function partenaires(f) {
		if (!f.le || !f.duree) return [];
		const { rayons } = fonds, toutes = annuaire(suivies().map((login) => ({
			login,
			nom: rayons.find((r) => r.login === login)?.streamer.nom ?? login
		})));
		const proche = (v) => v.entre[1] - v.entre[0] < FENETRE && Math.abs(v.vers - f.le) < FENETRE;
		const enRetour = rayons.filter((r) => tirees(r).some(({ video: v }) => proche(v) && invites(v.titre, r.login, toutes).includes(f.login))).map((r) => r.login);
		return [...  new Set([...invites(f.titre, f.login, toutes), ...enRetour])].slice(0, PARTENAIRES);
	}

	function candidates(f, r) {
		const moi = annuaire([f]), ici = new Set(morceaux(f.titre).map(plat));
		const note = (v) => (invites(v.titre, r.login, moi).length ? 2 : 0) + (morceaux(v.titre).some((m) => ici.has(plat(m))) ? 1 : 0);
		const loin = (v) => Math.max(0, Math.abs(v.vers - f.le) - Math.min((v.entre[1] - v.entre[0]) / 2, FENETRE));
		return tirees(r).filter(({ video: v }) => (v.duree ?? 0) >= COURTE && loin(v) < FENETRE).map((t) => ({
			video: t.video,
			liste: t.liste,
			n: note(t.video),
			d: Math.abs(t.video.vers - f.le)
		})).sort((a, b) => b.n - a.n || a.d - b.d).slice(0, ESSAIS).map(({ video, liste }) => ({
			video,
			liste
		}));
	}

	var communes = (l, duree, autre) => {
		let n = 0;
		for (let t = 0; t < duree; t += 10) if (ailleurs(l, t, autre) !== void 0) n += 10;
		return n;
	};
	var Double = class {
		#etat =   state("rien");
		get etat() {
			return get(this.#etat);
		}
		set etat(value) {
			set(this.#etat, value, true);
		}
		#avec =   state();
		get avec() {
			return get(this.#avec);
		}
		set avec(value) {
			set(this.#avec, value);
		}
		#autre =   state();
		get autre() {
			return get(this.#autre);
		}
		set autre(value) {
			set(this.#autre, value);
		}
		#dehors =   state(false);
		get dehors() {
			return get(this.#dehors);
		}
		set dehors(value) {
			set(this.#dehors, value, true);
		}
		#la =   state(false);
		get la() {
			return get(this.#la);
		}
		set la(value) {
			set(this.#la, value, true);
		}
		#refus =   state(false);
		get refus() {
			return get(this.#refus);
		}
		set refus(value) {
			set(this.#refus, value, true);
		}
		#adresse =   state("");
		get adresse() {
			return get(this.#adresse);
		}
		set adresse(value) {
			set(this.#adresse, value, true);
		}
		troncons = [];
		arret = new AbortController();
		pont;
		marche = false;
		sues =   new Map();
		async chercher(f, login) {
			this.fermer();
			this.arret = new AbortController();
			const { signal } = this.arret, cle = `${f.id} ${login}`;
			this.etat = "cherche";
			const pret = () => {
				pilote.regler("raconter", void 0);
				if (this.la) pilote.regler("son", { muet: true });
			};
			pilote.second = {
				etat: (e) => {
					this.marche = e.marche;
					this.regler(e);
				},
				pret
			};
			pret();
			try {
				const avec = (await streamers([login])).get(login);
				signal.throwIfAborted();
				if (!avec) {
					this.etat = "absent";
					return;
				}
				this.avec = avec;
				const su = this.sues.get(cle) ?? await this.trouver(f, avec, signal);
				signal.throwIfAborted();
				this.sues.set(cle, su);
				if (typeof su === "string") {
					this.etat = su;
					return;
				}
				this.troncons = su.troncons;
				const t = ailleurs(su.troncons, pilote.temps, su.autre.duree);
				const u = new URL(`${YOUTUBE}/embed/${su.autre.id}`);
				for (const [k, v] of Object.entries({
					autoplay: Number(this.marche),
					mute: 1,
					start: Math.floor(t ?? 0),
					rel: 0,
					playsinline: 1
				})) u.searchParams.set(k, String(v));
				this.adresse = u.href;
				this.dehors = t === void 0;
				this.autre = su.autre;
				this.etat = "ouvert";
			} catch (e) {
				if (!signal.aborted) this.etat = kindOf(e);
			}
		}
		async trouver(f, avec, signal) {
			const ici = await paroles(f.id, signal);
			if (!ici.texts.length) return "muette";
			const le = await jourExact(f.id, jourDe) ?? f.le;
			signal.throwIfAborted();
			const r = await rayonJusqua(avec, le, signal);
			for (const { video, liste } of r ? candidates({
				...f,
				le
			}, r) : []) {
				signal.throwIfAborted();
				const la = await paroles(video.id, signal).catch((e) => {
					if (kindOf(e) === "missing") return void 0;
					throw e;
				});
				const troncons = la ? caler(ici, la) : [];
				if (communes(troncons, f.duree, video.duree) >= COMMUN) return {
					autre: ficheDe(avec, r.chaine, video, liste),
					troncons
				};
			}
			return "absent";
		}
		fermer() {
			this.arret.abort();
			if (this.la) pilote.regler("son", { muet: false });
			pilote.second = void 0;
			this.etat = "rien";
			this.marche = false;
			this.avec = this.autre = void 0;
			this.troncons = [];
			this.dehors = this.la = this.refus = false;
			this.adresse = "";
		}

		tenir(cadre) {
			const pont = new Pont(cadre, (n) => this.recevoir(n), () => {
				if (this.la) pont.demander("son", { muet: false }).catch(() => {});
			});
			this.pont = pont;
			return () => {
				pont.fermer();
				if (this.pont === pont) this.pont = void 0;
			};
		}
		recevoir(n) {
			if (n.event === "geste") pilote.regler("marcher", { marche: n.marche });
			else if (n.event === "refus") this.refus = true;
			else if (n.event === "time") this.refus = false;
		}
		regler({ time, marche, vitesse = 1 }) {
			if (!this.pont?.pret || !this.autre) return;
			const la = time === void 0 ? void 0 : ailleurs(this.troncons, time, this.autre.duree);
			if (time !== void 0) this.dehors = la === void 0;
			this.pont.demander("suivre", {
				time: la,
				marche: marche && la !== void 0,
				vitesse
			}).catch(() => {});
		}

		ecouter(la) {
			this.la = la;
			pilote.regler("son", { muet: la });
			if (this.pont?.pret) this.pont.demander("son", { muet: !la }).catch(() => {});
		}
	};
	var double = new Double();

	var MUSIQUE = /\[\s*(?:m[uú]si[ckq]|muzyka|музыка|音楽|音乐|音樂)[^\]]*\]|♪/giu;
	var ATTENTE = 18, PAR_MOT = .5;
	var AVANT$1 = 2, GAIN = 15;
	var MUSICALE = .1;
	var voix = (ligne) => ligne.replace(MUSIQUE, " ").match(/[^\s.,!?>–—-]+/gu) ?? [];
	function pausesDe({ starts, texts }) {
		const dites = starts.map((de, i) => ({
			de,
			mots: voix(texts[i]).length
		})).filter((l) => l.mots);
		if (starts.length && starts.length - dites.length >= starts.length * MUSICALE) return "musique";
		const out = [];
		dites.forEach((l, i) => {
			const avant = dites[i - 1], a = l.de - AVANT$1, de = avant ? avant.de + Math.max(ATTENTE, avant.mots * PAR_MOT + AVANT$1) : 0;
			if (a - de >= GAIN) out.push({
				de,
				a
			});
		});
		return out;
	}
	var CLE$1 = "tse:archives:pauses";

	var RESTE = 20;
	var Pauses = class {
		#oui =   state(proxy((() => {
			try {
				return localStorage.getItem(CLE$1) === "oui";
			} catch {
				return false;
			}
		})()));
		get oui() {
			return get(this.#oui);
		}
		set oui(value) {
			set(this.#oui, value, true);
		}
		#etat =   state("rien");
		get etat() {
			return get(this.#etat);
		}
		set etat(value) {
			set(this.#etat, value, true);
		}
		#liste =   state([]);
		get liste() {
			return get(this.#liste);
		}
		set liste(value) {
			set(this.#liste, value);
		}
		#passee =   state();
		get passee() {
			return get(this.#passee);
		}
		set passee(value) {
			set(this.#passee, value);
		}
		video = "";
		arret = new AbortController();
		avant = -1;
		voulues =   new Set();
		presse = false;
		basculer() {
			this.oui = this.presse = !this.oui;
			try {
				localStorage.setItem(CLE$1, this.oui ? "oui" : "non");
			} catch {}
			this.passee = void 0;
			if (this.oui && this.video) this.lire();
		}

		ouvrir(video, ici) {
			this.fermer();
			this.video = video;
			this.presse = !ici;
			if (this.oui) this.lire();
		}
		fermer() {
			this.arret.abort();
			this.video = "";
			this.liste = [];
			this.etat = "rien";
			this.passee = void 0;
			this.voulues.clear();
			this.avant = -1;
			this.presse = false;
		}
		lire() {
			if (this.etat === "lit" || this.etat === "pret") return;
			this.arret = new AbortController();
			const { signal } = this.arret;
			this.etat = "lit";
			paroles(this.video, signal).then((p) => {
				if (signal.aborted) return;
				const l = pausesDe(p);
				this.liste = l === "musique" ? [] : l;
				this.etat = l === "musique" ? "musique" : p.texts.length ? "pret" : "muette";
			}, () => {
				if (!signal.aborted) this.etat = "panne";
			});
		}

		suivre(t$1) {
			const { avant, passee } = this;
			this.avant = t$1;
			if (passee) {
				const revenu = avant >= passee.a - 1 && t$1 < passee.a - 1;
				if (revenu && t$1 > passee.de - RESTE) this.voulues.add(passee.de);
				if (revenu || t$1 > passee.a + RESTE) this.passee = void 0;
			}
			if (!this.oui || this.etat !== "pret") return;
			const { presse } = this;
			this.presse = false;
			const arrive = t$1 > avant && t$1 - avant < 4;
			const p = this.liste.find((x) => t$1 >= x.de && t$1 < x.a - 1 && (presse || arrive && avant < x.de) && !this.voulues.has(x.de));
			if (!p) return;
			this.passee = p;
			pilote.commander("play", {
				time: p.a,
				dit: t("pausePassee", { duree: tempsDit(p.a - p.de) })
			});
		}
		revenir() {
			const p = this.passee;
			if (!p) return;
			this.voulues.add(p.de);
			this.passee = void 0;
			pilote.commander("play", { time: p.de });
		}
	};
	var pauses = new Pauses();

	var root$4 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		,
		" "
	]]);
	var root_1$4 =   from_tree([" ", [
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]], 1);
	var root_2$4 =   from_tree([["span", {
		class: "ta-anneau",
		"aria-hidden": "true"
	}], " "], 1);
	var root_3$4 =   from_tree([" ", [
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]], 1);
	var root_4$4 =   from_tree([[
		"p",
		{
			class: "ta-gestes-etat",
			role: "status"
		},
		,
	]]);
	var root_5$4 =   from_tree([[
		"span",
		null,
		" "
	]]);
	var root_6$3 =   from_tree([[
		"li",
		null,
		[
			"button",
			{ type: "button" },
			,
			[
				"b",
				null,
				" "
			],
			,
		]
	]]);
	var root_7$3 =   from_tree([[
		"div",
		{
			class: "ta-moment",
			role: "group"
		},
		[
			"p",
			{ role: "status" },
			" "
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			" "
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			" "
		],
		" ",
		["input", {
			type: "text",
			maxlength: "200"
		}],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			,
			" "
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			" "
		]
	]]);
	var root_8$3 =   from_tree([[
		"div",
		{ class: "ta-moments-ici" },
		["ul"],
		" ",
		,
	]]);
	var root_9$3 =   from_tree([
		[
			"div",
			{ class: "ta-gestes" },
			,
			" ",
			[
				"button",
				{ type: "button" },
				,
				" "
			],
			" ",
			,
		],
		" ",
		,
	], 1);
	function Gestes($$anchor, $$props) {
		push($$props, true);
		const

		RECUL = 5;
		const PAS = 5;
		const gardes =   user_derived(() => moments.de($$props.video));

		let choisi =   state(void 0);
		const ecrit =   user_derived(() => get(gardes).find((m) => m.pris === get(choisi)) ?? (get(choisi) === void 0 ? get(gardes).find((m) => m.t === $$props.debut) : void 0));
		user_effect(() => {
			$$props.video;
			return () => {
				set(choisi, void 0);
			};
		});
		let copie =   state(false);
		let champ =   state(void 0);
		async function garder() {
			if (!$$props.fiche) return;
			const m = moments.garder($$props.fiche, Math.max(0, pilote.temps - RECUL));
			set(choisi, m.pris, true);
			dire(m, m.t);
			await tick();
			get(champ)?.focus();
		}

		const dire = (m, a) => void parolesGardees(m.id).then((p) => {
			const dit = p && ditA(p, a);
			if (dit) moments.noter(m, { dit });
		});
		function aller(m, a = m.t) {
			set(choisi, m.pris, true);
			pilote.commander("play", { time: a });
		}
		function decaler(m, de) {
			const a = Math.max(0, m.t + de);
			moments.noter(m, { t: a });
			dire(m, a);
			aller(m, a);
		}
		async function partager(m) {
			set(copie, await copier(surYoutube({
				video: m.id,
				t: m.t
			})), true);
			setTimeout(() => set(copie, false), 1800);
		}
		const gagne =   user_derived(() => pauses.liste.reduce((n, p) => n + p.a - p.de, 0));
		var fragment = root_9$3();
		var div = first_child(fragment);
		var node = child(div);
		var consequent = ($$anchor) => {
			var button = root$4();
			var node_1 = child(button);
			Icone(node_1, { nom: "drapeau" });
			var text = sibling(node_1, 1, true);
			reset(button);
			template_effect(($0, $1) => {
				set_attribute(button, "title", $0);
				button.disabled = !pilote.demarre;
				set_text(text, $1);
			}, [() => t("momentAide"), () => t("momentGarder")]);
			delegated("click", button, () => void garder());
			append($$anchor, button);
		};
		if_block(node, ($$render) => {
			if ($$props.fiche) $$render(consequent);
		});
		var button_1 = sibling(node, 2);
		var node_2 = child(button_1);
		Icone(node_2, { nom: "avance" });
		var text_1 = sibling(node_2, 1, true);
		reset(button_1);
		var node_3 = sibling(button_1, 2);
		var consequent_7 = ($$anchor) => {
			var p_1 = root_4$4();
			var node_4 = child(p_1);
			var consequent_1 = ($$anchor) => {
				var fragment_1 = root_1$4();
				var text_2 = first_child(fragment_1);
				var button_2 = sibling(text_2);
				var text_3 = only_child(button_2, true);
				template_effect(($0, $1) => {
					set_text(text_2, `${$0 ?? ""} `);
					set_text(text_3, $1);
				}, [() => t("pausePassee", { duree: tempsDit(pauses.passee.a - pauses.passee.de) }), () => t("pauseRevenir")]);
				delegated("click", button_2, () => pauses.revenir());
				append($$anchor, fragment_1);
			};
			var consequent_2 = ($$anchor) => {
				var fragment_2 = root_2$4();
				var text_4 = sibling(first_child(fragment_2), 1, true);
				template_effect(($0) => set_text(text_4, $0), [() => t("readingCaptions")]);
				append($$anchor, fragment_2);
			};
			var consequent_3 = ($$anchor) => {
				var text_5 = text();
				template_effect(($0) => set_text(text_5, $0), [() => pauses.liste.length ? t("pausesCompte", {
					n: pauses.liste.length,
					duree: tempsDit(get(gagne))
				}) : t("pausesAucune")]);
				append($$anchor, text_5);
			};
			var consequent_4 = ($$anchor) => {
				var text_6 = text();
				template_effect(($0) => set_text(text_6, $0), [() => t("pausesMusique")]);
				append($$anchor, text_6);
			};
			var consequent_5 = ($$anchor) => {
				var text_7 = text();
				template_effect(($0) => set_text(text_7, $0), [() => t("pausesMuette")]);
				append($$anchor, text_7);
			};
			var consequent_6 = ($$anchor) => {
				var fragment_6 = root_3$4();
				var text_8 = first_child(fragment_6);
				var button_3 = sibling(text_8);
				var text_9 = only_child(button_3, true);
				template_effect(($0, $1) => {
					set_text(text_8, `${$0 ?? ""} `);
					set_text(text_9, $1);
				}, [() => t("pausesPanne"), () => t("retry")]);
				delegated("click", button_3, () => pauses.lire());
				append($$anchor, fragment_6);
			};
			if_block(node_4, ($$render) => {
				if (pauses.passee) $$render(consequent_1);
				else if (pauses.etat === "lit") $$render(consequent_2, 1);
				else if (pauses.etat === "pret") $$render(consequent_3, 2);
				else if (pauses.etat === "musique") $$render(consequent_4, 3);
				else if (pauses.etat === "muette") $$render(consequent_5, 4);
				else if (pauses.etat === "panne") $$render(consequent_6, 5);
			});
			reset(p_1);
			append($$anchor, p_1);
		};
		if_block(node_3, ($$render) => {
			if (pauses.oui) $$render(consequent_7);
		});
		reset(div);
		var node_5 = sibling(div, 2);
		var consequent_10 = ($$anchor) => {
			var div_1 = root_8$3();
			var ul = child(div_1);
			each(ul, 21, () => get(gardes), (m) => m.pris, ($$anchor, m) => {
				var li = root_6$3();
				var button_4 = child(li);
				var node_6 = child(button_4);
				Icone(node_6, {
					nom: "lire",
					taille: 12
				});
				var b = sibling(node_6);
				var text_10 = only_child(b, true);
				var node_7 = sibling(b);
				var consequent_8 = ($$anchor) => {
					var span = root_5$4();
					var text_11 = only_child(span, true);
					template_effect(($0) => set_text(text_11, $0), [() => nomMoment(get(m))]);
					append($$anchor, span);
				};
				if_block(node_7, ($$render) => {
					if (get(m).note || get(m).dit) $$render(consequent_8);
				});
				reset(button_4);
				reset(li);
				template_effect(($0) => {
					set_attribute(button_4, "aria-pressed", get(m) === get(ecrit));
					set_text(text_10, $0);
				}, [() => horloge(get(m).t)]);
				delegated("click", button_4, () => aller(get(m)));
				append($$anchor, li);
			});
			reset(ul);
			var node_8 = sibling(ul, 2);
			var consequent_9 = ($$anchor) => {
				const m =   user_derived(() => get(ecrit));
				var div_2 = root_7$3();
				var p_2 = child(div_2);
				var text_12 = only_child(p_2, true);
				var button_5 = sibling(p_2, 2);
				var text_13 = only_child(button_5);
				var button_6 = sibling(button_5, 2);
				var text_14 = only_child(button_6);
				var input = sibling(button_6, 2);
				remove_input_defaults(input);
				bind_this(input, ($$value) => set(champ, $$value), () => get(champ));
				var button_7 = sibling(input, 2);
				var node_9 = child(button_7);
				{
					let $0 =   user_derived(() => get(copie) ? "coche" : "copier");
					Icone(node_9, { get nom() {
						return get($0);
					} });
				}
				var text_15 = sibling(node_9, 1, true);
				reset(button_7);
				var button_8 = sibling(button_7, 2);
				var text_16 = only_child(button_8, true);
				reset(div_2);
				template_effect(($0, $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) => {
					set_attribute(div_2, "aria-label", $0);
					set_text(text_12, $1);
					set_attribute(button_5, "aria-label", $2);
					set_attribute(button_5, "title", $3);
					set_text(text_13, `−${$4 ?? ""}`);
					set_attribute(button_6, "aria-label", $5);
					set_attribute(button_6, "title", $6);
					set_text(text_14, `+${$7 ?? ""}`);
					set_value(input, get(m).note);
					set_attribute(input, "placeholder", $8);
					set_attribute(input, "aria-label", $9);
					set_text(text_15, $10);
					set_text(text_16, $11);
				}, [
					() => t("momentGarde", { t: horloge(get(m).t) }),
					() => t("momentGarde", { t: horloge(get(m).t) }),
					() => t("momentTot"),
					() => t("momentTot"),
					() => tempsDit(PAS),
					() => t("momentTard"),
					() => t("momentTard"),
					() => tempsDit(PAS),
					() => t("momentNote"),
					() => t("momentNote"),
					() => t(get(copie) ? "lienCopie" : "copierLien"),
					() => t("momentOter")
				]);
				delegated("click", button_5, () => decaler(get(m), -5));
				delegated("click", button_6, () => decaler(get(m), PAS));
				delegated("input", input, (e) => moments.noter(get(m), { note: e.currentTarget.value }));
				delegated("keydown", input, (e) => {
					if (e.key === "Enter") e.currentTarget.blur();
				});
				delegated("click", button_7, () => void partager(get(m)));
				delegated("click", button_8, () => moments.oter(get(m)));
				append($$anchor, div_2);
			};
			if_block(node_8, ($$render) => {
				if (get(ecrit)) $$render(consequent_9);
			});
			reset(div_1);
			template_effect(($0) => set_attribute(ul, "aria-label", $0), [() => t("momentsGardes")]);
			append($$anchor, div_1);
		};
		if_block(node_5, ($$render) => {
			if (get(gardes).length) $$render(consequent_10);
		});
		template_effect(($0, $1) => {
			set_class(button_1, 1, clsx(["ta-bouton", pauses.oui && "ta-bouton--vue"]));
			set_attribute(button_1, "aria-pressed", pauses.oui);
			set_attribute(button_1, "title", $0);
			set_text(text_1, $1);
		}, [() => t("pausesAide"), () => t("pausesSauter")]);
		delegated("click", button_1, () => pauses.basculer());
		append($$anchor, fragment);
		pop();
	}
	delegate([
		"click",
		"input",
		"keydown"
	]);

	var root$3 =   from_tree([[
		"div",
		{
			class: "ta-gestes ta-double",
			role: "group"
		},
		[
			"span",
			null,
			" "
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			" "
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			" "
		],
		" ",
		[
			"p",
			{
				class: "ta-gestes-etat",
				role: "status"
			},
			" "
		],
		" ",
		[
			"a",
			{ class: "ta-lien" },
			" "
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			" "
		]
	]]);
	var root_1$3 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		,
		" "
	]]);
	var root_2$3 =   from_tree([["span", {
		class: "ta-anneau",
		"aria-hidden": "true"
	}], " "], 1);
	var root_3$3 =   from_tree([" ", [
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]], 1);
	var root_4$3 =   from_tree([[
		"p",
		{
			class: "ta-gestes-etat",
			role: "status"
		},
		,
	]]);
	var root_5$3 =   from_tree([[
		"div",
		{ class: "ta-gestes" },
		,
		" ",
		,
	]]);
	function PointsDeVue($$anchor, $$props) {
		push($$props, true);

		let autres =   state([]);
		const logins =   user_derived(() => partenaires($$props.fiche).join());
		user_effect(() => {
			const l = get(logins) ? get(logins).split(",") : [];
			let vivant = true;
			(async () => {
				const connues = await Promise.all(l.map(sourcesConnues));
				const avec = l.filter((_, i) => connues[i] !== false);
				const noms = avec.length ? await streamers(avec).catch(() => void 0) : void 0;
				if (vivant) set(autres, avec.map((login) => ({
					login,
					nom: noms?.get(login)?.nom ?? login
				})));
			})();
			return () => {
				vivant = false;
			};
		});
		let choisi =   state("");
		const nom =   user_derived(() => double.avec?.nom ?? get(autres).find((x) => x.login === get(choisi))?.nom ?? get(choisi));
		function voir(login) {
			set(choisi, login, true);
			double.chercher($$props.fiche, login);
		}
		const id =   user_derived(() => $$props.fiche.id);
		user_effect(() => {
			get(id);
			return () => untrack(() => double.fermer());
		});
		var fragment = comment();
		var node = first_child(fragment);
		var consequent = ($$anchor) => {
			const autre =   user_derived(() => double.autre);
			var div = root$3();
			var span = child(div);
			var text = only_child(span, true);
			var button = sibling(span, 2);
			var text_1 = only_child(button, true);
			var button_1 = sibling(button, 2);
			var text_2 = only_child(button_1, true);
			var p = sibling(button_1, 2);
			var text_3 = only_child(p, true);
			var a = sibling(p, 2);
			var text_4 = only_child(a, true);
			var button_2 = sibling(a, 2);
			var text_5 = only_child(button_2, true);
			reset(div);
			template_effect(($0, $1, $2, $3, $4, $5) => {
				set_attribute(div, "aria-label", $0);
				set_text(text, $1);
				set_attribute(button, "aria-pressed", !double.la);
				set_text(text_1, $$props.fiche.nom);
				set_attribute(button_1, "aria-pressed", double.la);
				set_text(text_2, get(nom));
				set_text(text_3, $2);
				set_attribute(a, "title", get(autre).titre);
				set_attribute(a, "href", $3);
				set_text(text_4, $4);
				set_text(text_5, $5);
			}, [
				() => t("doubleNom"),
				() => t("doubleSon"),
				() => double.refus ? t("doubleRefus", { nom: get(nom) }) : double.dehors ? t("doubleDehors", { nom: get(nom) }) : t("doubleCale"),
				() => lien(lectureDe(get(autre))).href,
				() => t("doubleOuvrir", { nom: get(nom) }),
				() => t("doubleFermer")
			]);
			delegated("click", button, () => double.ecouter(false));
			delegated("click", button_1, () => double.ecouter(true));
			delegated("click", a, (e) => {
				ouvrirFiche(get(autre));
				lien(lectureDe(get(autre))).onclick(e);
			});
			delegated("click", button_2, () => double.fermer());
			append($$anchor, div);
		};
		var consequent_6 = ($$anchor) => {
			var div_1 = root_5$3();
			var node_1 = child(div_1);
			each(node_1, 17, () => get(autres), (x) => x.login, ($$anchor, x) => {
				var button_3 = root_1$3();
				var node_2 = child(button_3);
				Icone(node_2, { nom: "deux" });
				var text_6 = sibling(node_2, 1, true);
				reset(button_3);
				template_effect(($0, $1) => {
					set_attribute(button_3, "title", $0);
					button_3.disabled = double.etat === "cherche";
					set_text(text_6, $1);
				}, [() => t("doubleAide", { nom: get(x).nom }), () => t("doubleVoir", { nom: get(x).nom })]);
				delegated("click", button_3, () => voir(get(x).login));
				append($$anchor, button_3);
			});
			var node_3 = sibling(node_1, 2);
			var consequent_5 = ($$anchor) => {
				var p_1 = root_4$3();
				var node_4 = child(p_1);
				var consequent_1 = ($$anchor) => {
					var fragment_1 = root_2$3();
					var text_7 = sibling(first_child(fragment_1), 1, true);
					template_effect(($0) => set_text(text_7, $0), [() => t("doubleCherche", { nom: get(nom) })]);
					append($$anchor, fragment_1);
				};
				var consequent_2 = ($$anchor) => {
					var text_8 = text();
					template_effect(($0) => set_text(text_8, $0), [() => t("doubleMuette")]);
					append($$anchor, text_8);
				};
				var consequent_3 = ($$anchor) => {
					var text_9 = text();
					template_effect(($0) => set_text(text_9, $0), [() => t("doubleAbsent", { nom: get(nom) })]);
					append($$anchor, text_9);
				};
				var consequent_4 = ($$anchor) => {
					var fragment_4 = root_3$3();
					var text_10 = first_child(fragment_4);
					var button_4 = sibling(text_10);
					var text_11 = only_child(button_4, true);
					template_effect(($0, $1) => {
						set_text(text_10, `${$0 ?? ""} `);
						set_text(text_11, $1);
					}, [() => panne(double.etat), () => t("retry")]);
					delegated("click", button_4, () => voir(get(choisi)));
					append($$anchor, fragment_4);
				};
				if_block(node_4, ($$render) => {
					if (double.etat === "cherche") $$render(consequent_1);
					else if (double.etat === "muette") $$render(consequent_2, 1);
					else if (double.etat === "absent") $$render(consequent_3, 2);
					else if (double.etat !== "ouvert") $$render(consequent_4, 3);
				});
				reset(p_1);
				append($$anchor, p_1);
			};
			if_block(node_3, ($$render) => {
				if (double.etat !== "rien") $$render(consequent_5);
			});
			reset(div_1);
			append($$anchor, div_1);
		};
		if_block(node, ($$render) => {
			if (double.etat === "ouvert" && double.autre) $$render(consequent);
			else if (get(autres).length) $$render(consequent_6, 1);
		});
		append($$anchor, fragment);
		pop();
	}
	delegate(["click"]);

	var root$2 =   from_tree([["iframe", {
		referrerpolicy: "strict-origin-when-cross-origin",
		allow: "autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
	}]]);
	var root_1$2 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_2$2 =   from_tree([[
		"div",
		null,
		["iframe", {
			referrerpolicy: "strict-origin-when-cross-origin",
			allow: "autoplay; encrypted-media; fullscreen; picture-in-picture; clipboard-write"
		}],
		" ",
		,
	]]);
	var root_3$2 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			[
				"a",
				{
					class: "ta-lien",
					target: "_blank",
					rel: "noopener"
				},
				" "
			]
		]
	]]);
	var root_4$2 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "status"
		},
		,
		[
			"span",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_5$2 =   from_tree([[
		"b",
		null,
		"·"
	], " "], 1);
	var root_6$2 =   from_tree([[
		"b",
		null,
		"·"
	], " "], 1);
	var root_7$2 =   from_tree([
		[
			"a",
			null,
			" "
		],
		,
		,
	], 1);
	var root_8$2 =   from_tree([[
		"b",
		null,
		"·"
	]]);
	var root_9$2 =   from_tree([
		,
		,
		" "
	], 1);
	var root_10$2 =   from_tree([[
		"b",
		null,
		"·"
	]]);
	var root_11$1 =   from_tree([
		,
		,
		[
			"a",
			null,
			" "
		]
	], 1);
	var root_12$1 =   from_tree([
		,
		,
		" "
	], 1);
	var root_13$1 =   from_tree([[
		"button",
		{ type: "button" },
		,
		" "
	]]);
	var root_14$1 =   from_tree([["span", {
		class: "ta-anneau",
		"aria-hidden": "true"
	}]]);
	var root_15$1 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		,
		" "
	]]);
	var root_16$1 =   from_tree([[
		"p",
		null,
		" "
	]]);
	var root_17$1 =   from_tree([[
		"section",
		{ class: "ta-streamer" },
		[
			"a",
			null,
			,
		],
		" ",
		[
			"div",
			null,
			[
				"h2",
				null,
				[
					"a",
					null,
					" "
				],
				,
			],
			,
		],
		" ",
		[
			"a",
			{ class: "ta-bouton" },
			" "
		]
	]]);
	var root_18$1 =   from_tree([[
		"section",
		{ class: "ta-voisines" },
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				" "
			],
			[
				"a",
				null,
				" ",
				,
			]
		],
		" ",
		["div", { class: "ta-grille" }]
	]]);
	var root_19$1 =   from_tree([[
		"a",
		null,
		" ",
		,
	]]);
	var root_20$1 =   from_tree([[
		"section",
		{ class: "ta-voisines" },
		[
			"div",
			{ class: "ta-etagere-tete" },
			[
				"h2",
				null,
				" "
			],
			,
		],
		" ",
		[
			"div",
			{ class: "ta-grille" },
			,
		]
	]]);
	var root_21$1 =   from_tree([
		[
			"div",
			null,
			,
			" ",
			,
		],
		" ",
		[
			"div",
			{ class: "ta-infos" },
			,
			" ",
			,
			" ",
			,
			" ",
			,
			" ",
			[
				"div",
				{ class: "ta-infos-tete" },
				[
					"div",
					{ class: "ta-infos-texte" },
					[
						"p",
						{ class: "ta-date" },
						["i"],
						" "
					],
					" ",
					[
						"h1",
						null,
						" "
					],
					" ",
					[
						"p",
						{ class: "ta-ou" },
						,
						,
						,
					]
				],
				" ",
				[
					"div",
					{ class: "ta-infos-gestes" },
					[
						"a",
						{
							class: "ta-bouton",
							target: "_blank",
							rel: "noopener"
						},
						,
						" "
					],
					" ",
					[
						"button",
						{ type: "button" },
						,
					],
					" ",
					,
					" ",
					,
					" ",
					[
						"button",
						{
							type: "button",
							class: "ta-bouton"
						},
						,
						" "
					],
					" ",
					,
				]
			]
		],
		" ",
		,
		" ",
		,
	], 1);
	function Lecture($$anchor, $$props) {
		push($$props, true);
		const s =   user_derived(() => $$props.chaine?.streamer);
		let playlist =   state(void 0);
		let charge =   state(true);
		let copie =   state(false);
		const reprise =   user_derived(() => {
			$$props.route.video;
			return untrack(() => $$props.route.t === void 0 ? reprises.de($$props.route.video)?.t : void 0);
		});
		const depart =   user_derived(() => {
			$$props.route.video;
			return untrack(() => $$props.route.t ?? get(reprise) ?? 0);
		});

		let recommencee =   state("");
		const recommencer = () => {
			set(recommencee, $$props.route.video, true);
			pilote.commander("play", { time: 0 });
		};
		const adresseLecteur =   user_derived(() => {
			const u = new URL(`${YOUTUBE}/embed/${$$props.route.video}`);
			if (untrack(() => navigator.userActivation?.hasBeenActive)) u.searchParams.set("autoplay", "1");
			if (get(depart)) u.searchParams.set("start", String(get(depart)));
			u.searchParams.set("rel", "0");
			u.searchParams.set("playsinline", "1");
			return u.href;
		});
		user_effect(() => {
			const { liste, video } = $$props.route;
			const c = $$props.chaine;
			if (c && c.etat === "charge") {
				set(charge, true);
				return;
			}
			const p = untrack(() => get(playlist));
			if (p && (!liste || p.id === liste) && p.videos.some((v) => v.id === video)) {
				set(charge, false);
				return;
			}
			let vivant = true;
			set(charge, true);
			const lue = c && c.etat === "pret" ? untrack(() => c.trouver(liste, video)).catch(() => void 0) : Promise.resolve(void 0);
			(async () => {
				const trouvee = await lue;
				if (!vivant) return;
				set(playlist, trouvee);
				set(charge, false);
			})();
			return () => {
				vivant = false;
			};
		});
		const place =   user_derived(() => get(playlist)?.videos.findIndex((v) => v.id === $$props.route.video) ?? -1);
		const video =   user_derived(() => get(place) >= 0 ? get(playlist).videos[get(place)] : void 0);

		const voisines =   user_derived(() => get(playlist) ? [...get(playlist).videos.slice(get(place) + 1), ...get(playlist).videos.slice(0, Math.max(0, get(place))).reverse()].slice(0, 12) : []);
		const vers = (id) => ({
			vue: "lecture",
			login: $$props.route.login,
			liste: get(playlist)?.id ?? $$props.route.liste,
			video: id
		});

		const file =   user_derived(() => $$props.route.file ? plusTard.apres($$props.route.video) : []);

		const fiche =   user_derived(() => get(video) && get(s) ? ficheDe(get(s), $$props.chaine.yt?.titre || get(s).nom, get(video), $$props.route.liste ?? get(playlist)?.id) : ficheOuverte($$props.route.video) ?? plusTard.fiches.find((f) => f.id === $$props.route.video) ?? reprises.de($$props.route.video));
		async function autre() {
			const f = await surprise.tirer(temps.tient);
			if (!f || chemin.route !== $$props.route) return;
			ouvrirFiche(f);
			chemin.aller(lectureDe(f));
		}
		const vraieListe =   user_derived(() => get(playlist) && get(playlist).id.startsWith("PL") ? get(playlist).id : void 0);
		user_effect(() => {
			if (get(charge)) return;
			colonne.login = $$props.route.login;
			const page = {
				kind: "watch",
				listId: get(playlist)?.id,
				video: {
					id: $$props.route.video,
					title: get(video)?.titre ?? t("video"),
					channelId: !$$props.chaine?.yt?.partielle && $$props.chaine?.yt?.id || void 0,
					channel: $$props.chaine?.yt?.titre,
					duration: get(video)?.duree,
					publishedAt: get(video)?.le
				}
			};
			untrack(() => pilote.montrer(page));
		});
		user_effect(() => {
			const duree = get(video)?.duree ?? get(fiche)?.duree;

			const regarder = (f) => {
				const deja = vues.est($$props.route.video);
				f();
				if (!deja && get(fiche) && vues.est($$props.route.video)) annee.finir(get(fiche), duree);
			};
			pilote.surTemps = (s) => {
				regarder(() => vues.suivre($$props.route.video, duree, s));
				pauses.suivre(s);
				if (get(fiche)) {
					reprises.suivre({
						...get(fiche),
						duree
					}, s);
					annee.suivre(get(fiche), s);
				}
			};
			pilote.surFin = () => {
				regarder(() => vues.finir($$props.route.video, duree));
				reprises.finir($$props.route.video);
				if ($$props.route.file) {
					if (get(file)[0]) chemin.aller({
						...lectureDe(get(file)[0]),
						file: true
					});
					return;
				}
				const v = get(playlist)?.videos[get(place) + 1];
				if (v && get(place) >= 0) chemin.aller(vers(v.id));
			};
			return () => {
				pilote.surFin = pilote.surTemps = () => {};
			};
		});
		user_effect(() => {
			const { video: v } = $$props.route;
			untrack(() => {
				alerte.voir(v);
				manques.voir(v);
			});
		});
		user_effect(() => {
			$$props.route.video;
			return () => {
				reprises.quitter();
				annee.quitter();
				set(recommencee, "");
			};
		});
		user_effect(() => {
			const { video } = $$props.route;
			untrack(() => pauses.ouvrir(video, $$props.route.t !== void 0));
			return () => pauses.fermer();
		});
		const titre =   user_derived(() => get(video)?.titre ?? get(fiche)?.titre);
		user_effect(() => tenirTitre(`${get(titre) ?? t("archives")} - Twitch`));

		parJeu.charger();
		const jeu =   user_derived(() => parJeu.de(get(titre), $$props.route.login));
		const vue =   user_derived(() => vues.est($$props.route.video));
		const gardee =   user_derived(() => plusTard.a($$props.route.video));
		async function partager() {
			set(copie, await copier(surYoutube({ video: $$props.route.video })), true);
			setTimeout(() => set(copie, false), 1800);
		}
		var fragment = root_21$1();
		var div = first_child(fragment);
		var node = child(div);
		key(node, () => $$props.route.video, ($$anchor) => {
			var iframe = root$2();
			attach(iframe, () => (el) => pilote.tenir(el));
			template_effect(($0) => {
				set_attribute(iframe, "src", get(adresseLecteur));
				set_attribute(iframe, "title", $0);
			}, [() => get(video)?.titre ?? t("lecteur")]);
			append($$anchor, iframe);
		});
		var node_1 = sibling(node, 2);
		var consequent_1 = ($$anchor) => {
			var div_1 = root_2$2();
			var iframe_1 = child(div_1);
			attach(iframe_1, () => (el) => double.tenir(el));
			var node_2 = sibling(iframe_1, 2);
			var consequent = ($$anchor) => {
				var p_1 = root_1$2();
				var text = only_child(p_1, true);
				template_effect(($0) => set_text(text, $0), [() => t("doubleDehors", { nom: double.avec.nom })]);
				append($$anchor, p_1);
			};
			if_block(node_2, ($$render) => {
				if (double.dehors) $$render(consequent);
			});
			reset(div_1);
			template_effect(() => {
				set_class(div_1, 1, clsx(["ta-second", double.dehors && "ta-second--dehors"]));
				set_attribute(iframe_1, "src", double.adresse);
				set_attribute(iframe_1, "title", double.autre.titre);
			});
			append($$anchor, div_1);
		};
		if_block(node_1, ($$render) => {
			if (double.adresse && double.autre) $$render(consequent_1);
		});
		reset(div);
		var div_2 = sibling(div, 2);
		var node_3 = child(div_2);
		var consequent_2 = ($$anchor) => {
			var p_2 = root_3$2();
			var node_4 = child(p_2);
			Icone(node_4, { nom: "note" });
			var span = sibling(node_4);
			var text_1 = child(span);
			var a = sibling(text_1);
			var text_2 = only_child(a, true);
			reset(span);
			reset(p_2);
			template_effect(($0, $1, $2) => {
				set_text(text_1, `${$0 ?? ""} `);
				set_attribute(a, "href", $1);
				set_text(text_2, $2);
			}, [
				() => t("nonLue"),
				() => surYoutube({ video: $$props.route.video }),
				() => t("ouvrirLa")
			]);
			append($$anchor, p_2);
		};
		if_block(node_3, ($$render) => {
			if (pilote.refus) $$render(consequent_2);
		});
		var node_5 = sibling(node_3, 2);
		var consequent_3 = ($$anchor) => {
			var p_3 = root_4$2();
			var node_6 = child(p_3);
			Icone(node_6, { nom: "lire" });
			var span_1 = sibling(node_6);
			var text_3 = child(span_1);
			var button = sibling(text_3);
			var text_4 = only_child(button, true);
			reset(span_1);
			reset(p_3);
			template_effect(($0, $1) => {
				set_text(text_3, `${$0 ?? ""} `);
				set_text(text_4, $1);
			}, [() => t("repriseA", { t: horloge(get(reprise)) }), () => t("depuisDebut")]);
			delegated("click", button, recommencer);
			append($$anchor, p_3);
		};
		if_block(node_5, ($$render) => {
			if (get(reprise) && get(recommencee) !== $$props.route.video) $$render(consequent_3);
		});
		var node_7 = sibling(node_5, 2);
		Gestes(node_7, {
			get video() {
				return $$props.route.video;
			},
			get fiche() {
				return get(fiche);
			},
			get debut() {
				return $$props.route.t;
			}
		});
		var node_8 = sibling(node_7, 2);
		var consequent_4 = ($$anchor) => {
			PointsDeVue($$anchor, { get fiche() {
				return get(fiche);
			} });
		};
		if_block(node_8, ($$render) => {
			if (get(fiche)) $$render(consequent_4);
		});
		var div_3 = sibling(node_8, 2);
		var div_4 = child(div_3);
		var p_4 = child(div_4);
		var text_5 = sibling(child(p_4), 1, true);
		reset(p_4);
		var h1 = sibling(p_4, 2);
		var text_6 = only_child(h1, true);
		var p_5 = sibling(h1, 2);
		var node_9 = child(p_5);
		var consequent_7 = ($$anchor) => {
			var fragment_2 = root_7$2();
			var a_1 = first_child(fragment_2);
			attribute_effect(a_1, ($0) => ({
				class: "ta-lien",
				...$0
			}), [() => lien({
				vue: "chaine",
				login: $$props.route.login,
				liste: get(playlist).id
			})]);
			var text_7 = only_child(a_1, true);
			var node_10 = sibling(a_1);
			var consequent_5 = ($$anchor) => {
				var fragment_3 = root_5$2();
				var text_8 = sibling(first_child(fragment_3), 1, true);
				template_effect(($0) => set_text(text_8, $0), [() => t("place", {
					i: get(place) + 1,
					n: get(playlist).videos.length
				})]);
				append($$anchor, fragment_3);
			};
			if_block(node_10, ($$render) => {
				if (get(place) >= 0) $$render(consequent_5);
			});
			var node_11 = sibling(node_10);
			var consequent_6 = ($$anchor) => {
				var fragment_4 = root_6$2();
				var text_9 = sibling(first_child(fragment_4), 1, true);
				template_effect(($0) => set_text(text_9, $0), [() => avancee(get(playlist), vues.combien(get(playlist).videos))]);
				append($$anchor, fragment_4);
			};
			var d =   user_derived(() => vues.combien(get(playlist).videos));
			if_block(node_11, ($$render) => {
				if (get(d)) $$render(consequent_6);
			});
			template_effect(($0) => set_text(text_7, $0), [() => nomListe(get(playlist))]);
			append($$anchor, fragment_2);
		};
		if_block(node_9, ($$render) => {
			if (get(playlist)) $$render(consequent_7);
		});
		var node_12 = sibling(node_9);
		var consequent_9 = ($$anchor) => {
			var fragment_5 = root_9$2();
			var node_13 = first_child(fragment_5);
			var consequent_8 = ($$anchor) => {
				append($$anchor, root_8$2());
			};
			if_block(node_13, ($$render) => {
				if (get(playlist)) $$render(consequent_8);
			});
			var text_10 = sibling(node_13, 1, true);
			template_effect(($0) => set_text(text_10, $0), [() => horloge(get(video).duree)]);
			append($$anchor, fragment_5);
		};
		if_block(node_12, ($$render) => {
			if (get(video)?.duree) $$render(consequent_9);
		});
		var node_14 = sibling(node_12);
		var consequent_11 = ($$anchor) => {
			var fragment_6 = root_11$1();
			var node_15 = first_child(fragment_6);
			var consequent_10 = ($$anchor) => {
				append($$anchor, root_10$2());
			};
			if_block(node_15, ($$render) => {
				if (get(playlist) || get(video)?.duree) $$render(consequent_10);
			});
			var a_2 = sibling(node_15);
			attribute_effect(a_2, ($0, $1) => ({
				class: "ta-lien",
				title: $0,
				...$1
			}), [() => t("jeuVideos", { jeu: get(jeu).nom }), () => lien({
				vue: "archives",
				onglet: "jeux",
				jeu: get(jeu).id
			})]);
			var text_11 = only_child(a_2, true);
			template_effect(() => set_text(text_11, get(jeu).nom));
			append($$anchor, fragment_6);
		};
		if_block(node_14, ($$render) => {
			if (get(jeu)) $$render(consequent_11);
		});
		reset(p_5);
		reset(div_4);
		var div_5 = sibling(div_4, 2);
		var a_3 = child(div_5);
		var node_16 = child(a_3);
		Youtube(node_16, {});
		var text_12 = sibling(node_16, 1, true);
		reset(a_3);
		var button_1 = sibling(a_3, 2);
		var node_17 = child(button_1);
		var consequent_12 = ($$anchor) => {
			var fragment_7 = root_12$1();
			var node_18 = first_child(fragment_7);
			Icone(node_18, { nom: "coche" });
			var text_13 = sibling(node_18, 1, true);
			template_effect(($0) => set_text(text_13, $0), [() => t("vue")]);
			append($$anchor, fragment_7);
		};
		var alternate = ($$anchor) => {
			var text_14 = text();
			template_effect(($0) => set_text(text_14, $0), [() => t("marquerVue")]);
			append($$anchor, text_14);
		};
		if_block(node_17, ($$render) => {
			if (get(vue)) $$render(consequent_12);
			else $$render(alternate, -1);
		});
		reset(button_1);
		var node_19 = sibling(button_1, 2);
		var consequent_13 = ($$anchor) => {
			var button_2 = root_13$1();
			var node_20 = child(button_2);
			{
				let $0 =   user_derived(() => get(gardee) ? "signetPlein" : "signet");
				Icone(node_20, { get nom() {
					return get($0);
				} });
			}
			var text_15 = sibling(node_20, 1, true);
			reset(button_2);
			template_effect(($0, $1) => {
				set_class(button_2, 1, clsx(["ta-bouton", get(gardee) && "ta-bouton--vue"]));
				set_attribute(button_2, "aria-pressed", get(gardee));
				set_attribute(button_2, "title", $0);
				set_text(text_15, $1);
			}, [() => get(gardee) ? t("plusTardOter") : void 0, () => t("plusTard")]);
			delegated("click", button_2, () => plusTard.basculer(get(fiche)));
			append($$anchor, button_2);
		};
		if_block(node_19, ($$render) => {
			if (get(fiche)) $$render(consequent_13);
		});
		var node_21 = sibling(node_19, 2);
		var consequent_15 = ($$anchor) => {
			var button_3 = root_15$1();
			var node_22 = child(button_3);
			var consequent_14 = ($$anchor) => {
				append($$anchor, root_14$1());
			};
			var alternate_1 = ($$anchor) => {
				Icone($$anchor, { nom: "de" });
			};
			if_block(node_22, ($$render) => {
				if (surprise.cherche) $$render(consequent_14);
				else $$render(alternate_1, -1);
			});
			var text_16 = sibling(node_22, 1, true);
			reset(button_3);
			template_effect(($0, $1) => {
				set_attribute(button_3, "title", $0);
				button_3.disabled = surprise.cherche;
				set_text(text_16, $1);
			}, [() => t("surprendsAide"), () => t("surpriseAutre")]);
			delegated("click", button_3, () => void autre());
			append($$anchor, button_3);
		};
		if_block(node_21, ($$render) => {
			if (surprise.derniere === $$props.route.video) $$render(consequent_15);
		});
		var button_4 = sibling(node_21, 2);
		var node_23 = child(button_4);
		{
			let $0 =   user_derived(() => get(copie) ? "coche" : "partager");
			Icone(node_23, { get nom() {
				return get($0);
			} });
		}
		var text_17 = sibling(node_23, 1, true);
		reset(button_4);
		var node_24 = sibling(button_4, 2);
		{
			let $0 =   user_derived(() => t("plusOptions"));
			let $1 =   user_derived(() => menuVideo($$props.route.video, get(vraieListe)));
			Menu(node_24, {
				grand: true,
				get nom() {
					return get($0);
				},
				get choix() {
					return get($1);
				}
			});
		}
		reset(div_5);
		reset(div_3);
		reset(div_2);
		var node_25 = sibling(div_2, 2);
		var consequent_18 = ($$anchor) => {
			var section = root_17$1();
			var a_4 = child(section);
			Avatar(child(a_4), {
				get src() {
					return get(s).avatar;
				},
				get nom() {
					return get(s).nom;
				},
				taille: 72
			});
			reset(a_4);
			var div_6 = sibling(a_4, 2);
			var h2 = child(div_6);
			var a_5 = child(h2);
			var text_18 = only_child(a_5, true);
			var node_27 = sibling(a_5);
			var consequent_16 = ($$anchor) => {
				Verifie($$anchor, {});
			};
			if_block(node_27, ($$render) => {
				if (get(s).partenaire) $$render(consequent_16);
			});
			reset(h2);
			var node_28 = sibling(h2);
			var consequent_17 = ($$anchor) => {
				var p_6 = root_16$1();
				var text_19 = only_child(p_6, true);
				template_effect(($0) => set_text(text_19, $0), [() => t("followers", { n: abrege(get(s).followers) })]);
				append($$anchor, p_6);
			};
			if_block(node_28, ($$render) => {
				if (get(s).followers !== void 0) $$render(consequent_17);
			});
			reset(div_6);
			var a_6 = sibling(div_6, 2);
			var text_20 = only_child(a_6, true);
			reset(section);
			template_effect(($0, $1) => {
				set_attribute(a_4, "href", `https://www.twitch.tv/${get(s).login ?? ""}`);
				set_attribute(a_4, "aria-label", $0);
				set_attribute(a_5, "href", `https://www.twitch.tv/${get(s).login ?? ""}`);
				set_text(text_18, get(s).nom);
				set_attribute(a_6, "href", `https://www.twitch.tv/${get(s).login ?? ""}`);
				set_text(text_20, $1);
			}, [() => t("pageTwitch", { nom: get(s).nom }), () => t($$props.chaine.enLive ? "regarderLive" : "voirChaine")]);
			append($$anchor, section);
		};
		if_block(node_25, ($$render) => {
			if (get(s)) $$render(consequent_18);
		});
		var node_29 = sibling(node_25, 2);
		var consequent_19 = ($$anchor) => {
			var section_1 = root_18$1();
			var div_7 = child(section_1);
			var h2_1 = child(div_7);
			var text_21 = only_child(h2_1, true);
			var a_7 = sibling(h2_1);
			attribute_effect(a_7, ($0) => ({
				class: "ta-lien ta-tout-lire",
				...$0
			}), [() => lien({
				vue: "archives",
				onglet: "liste"
			})]);
			var text_22 = child(a_7, true);
			Icone(sibling(text_22), {
				nom: "droite",
				taille: 16
			});
			reset(a_7);
			reset(div_7);
			var div_8 = sibling(div_7, 2);
			each(div_8, 21, () => get(file).slice(0, 12), (f) => f.id, ($$anchor, f) => {
				{
					let $0 =   user_derived(() => streamerDe(get(f)));
					let $1 =   user_derived(() => quandVideo(get(f)));
					CarteVideo($$anchor, {
						get streamer() {
							return get($0);
						},
						get chaine() {
							return get(f).chaine;
						},
						get video() {
							return get(f);
						},
						get liste() {
							return get(f).liste;
						},
						get bas() {
							return get($1);
						},
						file: true
					});
				}
			});
			reset(div_8);
			reset(section_1);
			template_effect(($0, $1) => {
				set_text(text_21, $0);
				set_text(text_22, $1);
			}, [() => t("suiteListe"), () => t("maListe")]);
			append($$anchor, section_1);
		};
		var consequent_23 = ($$anchor) => {
			var section_2 = root_20$1();
			var div_9 = child(section_2);
			var h2_2 = child(div_9);
			var text_23 = only_child(h2_2, true);
			var node_31 = sibling(h2_2);
			var consequent_20 = ($$anchor) => {
				var a_8 = root_19$1();
				attribute_effect(a_8, ($0) => ({
					class: "ta-lien ta-tout-lire",
					...$0
				}), [() => lien({
					vue: "chaine",
					login: $$props.route.login,
					liste: get(playlist).id
				})]);
				var text_24 = child(a_8, true);
				Icone(sibling(text_24), {
					nom: "droite",
					taille: 16
				});
				reset(a_8);
				template_effect(($0) => set_text(text_24, $0), [() => t("toutAfficher")]);
				append($$anchor, a_8);
			};
			if_block(node_31, ($$render) => {
				if (get(playlist)) $$render(consequent_20);
			});
			reset(div_9);
			var div_10 = sibling(div_9, 2);
			var node_33 = child(div_10);
			var consequent_21 = ($$anchor) => {
				Fantomes($$anchor, { n: 3 });
			};
			var consequent_22 = ($$anchor) => {
				var fragment_13 = comment();
				each(first_child(fragment_13), 17, () => get(voisines), (v) => v.id, ($$anchor, v) => {
					{
						let $0 =   user_derived(() => $$props.chaine.yt?.titre ?? "");
						let $1 =   user_derived(() => get(playlist)?.id ?? $$props.route.liste);
						let $2 =   user_derived(() => quandVideo(get(v)));
						CarteVideo($$anchor, {
							get streamer() {
								return get(s);
							},
							get chaine() {
								return get($0);
							},
							get video() {
								return get(v);
							},
							get liste() {
								return get($1);
							},
							get bas() {
								return get($2);
							}
						});
					}
				});
				append($$anchor, fragment_13);
			};
			if_block(node_33, ($$render) => {
				if (get(charge) && !get(voisines).length) $$render(consequent_21);
				else if (get(s)) $$render(consequent_22, 1);
			});
			reset(div_10);
			reset(section_2);
			template_effect(($0) => set_text(text_23, $0), [() => t(get(playlist)?.id.startsWith("UU") ? "autresVideos" : "memePlaylist")]);
			append($$anchor, section_2);
		};
		if_block(node_29, ($$render) => {
			if (get(file).length) $$render(consequent_19);
			else if (get(charge) || get(voisines).length) $$render(consequent_23, 1);
		});
		template_effect(($0, $1, $2, $3, $4, $5, $6) => {
			set_class(div, 1, clsx(["ta-lecteur", double.adresse && "ta-lecteur--deux"]));
			set_text(text_5, $0);
			set_attribute(h1, "title", get(titre));
			set_text(text_6, $1);
			set_attribute(a_3, "href", $2);
			set_text(text_12, $3);
			set_class(button_1, 1, clsx(["ta-bouton", get(vue) && "ta-bouton--vue"]));
			set_attribute(button_1, "aria-label", $4);
			set_attribute(button_1, "title", $5);
			set_text(text_17, $6);
		}, [
			() => get(video) ?? get(fiche) ? quandVideo(get(video) ?? get(fiche)) || t("archiveYT") : get(charge) ? "…" : t("archiveYT"),
			() => get(titre) ?? (get(charge) ? " " : t("videoYT")),
			() => surYoutube({
				video: $$props.route.video,
				liste: get(vraieListe)
			}),
			() => t("ouvrirYT"),
			() => get(vue) ? t("vueRetirer") : void 0,
			() => get(vue) ? t("retirerCoche") : void 0,
			() => t(get(copie) ? "lienCopie" : "partager")
		]);
		delegated("click", button_1, () => vues.marquer($$props.route.video, !get(vue)));
		delegated("click", button_4, partager);
		append($$anchor, fragment);
		pop();
	}
	delegate(["click"]);

	function pieces(text, marks) {
		const out = [];
		let at = 0;
		for (const [from, to] of marks) {
			if (from > at) out.push({
				text: text.slice(at, from),
				marked: false
			});
			out.push({
				text: text.slice(from, to),
				marked: true
			});
			at = to;
		}
		if (at < text.length) out.push({
			text: text.slice(at),
			marked: false
		});
		return out;
	}

	var LANGUAGE_NAMES = {
		en: "English",
		es: "Spanish",
		ja: "Japanese",
		de: "German",
		fr: "French"
	};

	var readiness = async (ask) => {
		try {
			const answer = await ask?.();
			if (answer === "available") return "ready";
			return answer === "downloadable" || answer === "downloading" ? "download" : "none";
		} catch {
			return "none";
		}
	};
	var monitor = (onDownload) => (m) => m.addEventListener("downloadprogress", (e) => onDownload?.(e.loaded));
	var translatorReadiness = (from, to) => readiness("Translator" in self ? () => Translator.availability({
		sourceLanguage: from,
		targetLanguage: to
	}) : void 0);
	async function translateAll(texts, from, to, o = {}) {
		const translator = await Translator.create({
			sourceLanguage: from,
			targetLanguage: to,
			monitor: monitor(o.onDownload),
			signal: o.signal
		});
		try {
			const out = [];
			for (const text of texts) out.push((await translator.translate(text, { signal: o.signal })).trim());
			return out;
		} finally {
			translator.destroy();
		}
	}

	var FLUENT = [
		"en",
		"es",
		"ja",
		"de",
		"fr"
	];
	var speak = (lang) => lang && FLUENT.includes(lang) ? lang : "en";
	var meaningOptions = (asked, heard) => ({
		expectedInputs: [{
			type: "text",
			languages: [...  new Set(["en", speak(asked)])]
		}],
		expectedOutputs: [{
			type: "text",
			languages: [speak(heard)]
		}]
	});
	var meaningReadiness = (asked, heard) => FLUENT.includes(heard) ? readiness("LanguageModel" in self ? () => LanguageModel.availability(meaningOptions(asked, heard)) : void 0) : Promise.resolve("none");
	var EXPRESSIONS = {
		type: "object",
		properties: { expressions: {
			type: "array",
			items: { type: "string" },
			maxItems: 14
		} },
		required: ["expressions"],
		additionalProperties: false
	};

	async function expressionsFor(topic, asked, heard, o = {}) {
		const model = await LanguageModel.create({
			...meaningOptions(asked, heard),
			initialPrompts: [{
				role: "system",
				content: "You prepare searches in video subtitles. Given a topic, list the words and short expressions (one to three words each) that people actually say aloud when they talk about this topic: synonyms, everyday phrasings and closely related verbs or nouns. Avoid generic words that would match any video."
			}],
			monitor: monitor(o.onDownload),
			signal: o.signal
		});
		try {
			const answer = await model.prompt(`Topic: ${JSON.stringify(topic)}\nWrite the expressions in ${LANGUAGE_NAMES[speak(heard)] ?? "English"}.`, {
				responseConstraint: EXPRESSIONS,
				signal: o.signal
			});
			return cleanExpressions(JSON.parse(answer)?.expressions, topic);
		} finally {
			model.destroy();
		}
	}

	function cleanExpressions(raw, topic) {
		if (!Array.isArray(raw)) return [];
		const seen =   new Set([topic.trim().toLowerCase()]);
		const out = [];
		for (const item of raw) {
			if (typeof item !== "string") continue;
			const text = item.replace(/["«»“”|]/g, "").replace(/\s+/g, " ").trim();
			const key = text.toLowerCase();
			if (text.length < 3 || text.split(" ").length > 4 || seen.has(key)) continue;
			seen.add(key);
			out.push(text);
		}
		return out.slice(0, 14);
	}

	var RULES = [
		[/œu|oeu/g, "eu"],
		[/œ|oe|æ/g, "e"],
		[/ph/g, "f"],
		[/sch|sh|ch/g, "S"],
		[/th/g, "t"],
		[/gh/g, "g"],
		[/w/g, "v"],
		[/tion/g, "sion"],
		[/([a-z])\1+/g, "$1"],
		[/qu|q|ck/g, "k"],
		[/c(?=[eiy])/g, "s"],
		[/c/g, "k"],
		[/gu(?=[eiy])/g, "G"],
		[/g(?=[eiy])/g, "j"],
		[/G/g, "g"],
		[/(ain|ein|aim|in|im|yn|ym|un|um)(?![aeiouynm])/g, "I"],
		[/(an|am|en|em)(?![aeiouynm])/g, "A"],
		[/(on|om)(?![aeiouynm])/g, "O"],
		[/eau|au/g, "o"],
		[/ou/g, "U"],
		[/oi/g, "va"],
		[/ai|ei|ey|ay/g, "e"],
		[/y/g, "i"],
		[/z/g, "s"],
		[/x/g, "ks"],
		[/h/g, ""],
		[/(er|ez|et|es|ent)$/g, "e"],
		[/e?[sdtp]?$/g, ""],
		[/([a-zA-Z])\1+/g, "$1"]
	];

	var keys =   new Map();
	var MOST_KEYS = 3e5;
	function phoneticKey(word) {
		const known = keys.get(word);
		if (known !== void 0) return known;
		let key = word;
		for (const [pattern, by] of RULES) key = key.replace(pattern, by);
		key ||= word;
		if (keys.size >= MOST_KEYS) keys.clear();
		keys.set(word, key);
		return key;
	}

	function editDistance(a, b, max) {
		if (Math.abs(a.length - b.length) > max) return max + 1;
		let before = [];
		let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
		for (let i = 1; i <= a.length; i++) {
			const row = [i];
			let best = i;
			for (let j = 1; j <= b.length; j++) {
				const same = a[i - 1] === b[j - 1];
				let d = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (same ? 0 : 1));
				if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, before[j - 2] + 1);
				row.push(d);
				if (d < best) best = d;
			}
			if (best > max) return max + 1;
			before = previous;
			previous = row;
		}
		return previous[b.length];
	}

	function soundsLike(wanted, heard, wantedKey = phoneticKey(wanted)) {
		if (wanted === heard) return true;
		const n = wanted.length;
		if (n < 4 || Math.abs(n - heard.length) > 3) return false;
		const key = phoneticKey(heard);
		if (key === wantedKey) return wantedKey.length >= 3;
		if (n < 6 || key[0] !== wantedKey[0]) return false;
		if (n < 9) return editDistance(wanted, heard, 1) <= 1 || Math.min(key.length, wantedKey.length) > 4 && editDistance(wantedKey, key, 1) <= 1;
		return editDistance(wanted, heard, 2) <= 2 || editDistance(wantedKey, key, 1) <= 1;
	}

	var MAX_VARIANTS = 8;

	var MAX_LATE = 12;

	var SHORTEST = 4;
	var SHORTEST_SPLIT = 6;

	var Ear = class {
		vocabulary;
		wanted;
		key;
		known;
		active;

		halves =   new Set();
		split;
		pairs =   new Map();
		chosen =   new Set();
		fresh =   new Set();
		constructor(word, vocabulary) {
			this.vocabulary = vocabulary;
			this.wanted = words(normalize(word)).join("");
			this.key = phoneticKey(this.wanted);
			this.known = new Set(inflections(this.wanted));
			this.active = this.wanted.length >= SHORTEST && !isUnspaced(this.wanted);
		}

		hear(heard) {
			if (!this.active) return;
			const { wanted, key, halves } = this;
			const splits = wanted.length >= SHORTEST_SPLIT;
			const before = halves.size;
			for (const word of heard) {
				const gap = word.length - wanted.length;
				if (gap > 3 || this.known.has(word) || isStopword(word)) continue;
				if (gap >= -3 && !word.startsWith(wanted) && soundsLike(wanted, word, key)) this.fresh.add(word);
				if (splits && gap < 0 && key.startsWith(phoneticKey(word).slice(0, 2))) halves.add(word);
			}
			if (halves.size > before) this.split = void 0;
		}

		hearPairs(doc) {
			if (!this.halves.size) return;
			const { wanted, key } = this;
			this.split ??= new RegExp(`(?<![\\p{L}\\p{N}])(${[...this.halves].join("|")})[^\\p{L}\\p{N}]([\\p{L}\\p{N}]{1,${wanted.length + 1}})(?![\\p{L}\\p{N}])`, "gu");
			for (const [, first, second] of doc.flat.matchAll(this.split)) {
				const joined = first + second;
				if (Math.abs(joined.length - wanted.length) > 2 || joined === wanted || isStopword(second)) continue;
				const text = `${first} ${second}`;
				const count = this.pairs.get(text);
				if (count === void 0 && !soundsLike(wanted, joined, key)) continue;
				if (count === void 0) this.fresh.add(text);
				this.pairs.set(text, (count ?? 0) + 1);
			}
		}
		count(text) {
			return this.pairs.get(text) ?? this.vocabulary.count(text);
		}

		settle() {
			const before = this.chosen.size;
			const most = before ? MAX_LATE : MAX_VARIANTS;
			const byCount = [...this.fresh].sort((a, b) => this.count(b) - this.count(a) || a.localeCompare(b));
			for (const text of byCount) if (this.chosen.size < most) this.chosen.add(text);
			this.fresh =   new Set();
			return this.chosen.size > before;
		}
		variants() {
			return [...this.chosen].map((text) => ({
				text,
				count: this.count(text)
			})).sort((a, b) => b.count - a.count || a.text.localeCompare(b.text));
		}
	};
	var everyday_default = {
		fr: [
			"abord absolument accord acheter adore age aide ailleurs aime ainsi air ait allait aller allez alors amis annee annees annonce ans appelle apres argent arrete arreter arrive arriver assez attendre attention aucun aucune aujourd aura aurais aurait aussi autant autour autre autres aux avaient avais avait avance avant avec avez avis avoir bah bas base beau beaucoup belle ben besoin bien bientot bon bonne bonnes bons bout bref but capable car cas cause cela celle celui certain certaines certains ces cet cette ceux chacun chaine chance change changer chaque cher cherche chercher chez choix chose choses cinq clair clairement classique combien comme commence commencer comment completement complique comprendre compris compte connait connu continue continuer contre corps cote coup cours cree creer crois cœur dans debut decide decouvrir dedans deja dela demande demander depart depuis dernier derniere dernieres derniers derriere des dessus deux deuxieme devant devenir devenu devient differentes differents difficile dire directement dis disent dit doit donc donne donner dont doute droit ecrit effet egalement elle elles encore enfants enfin enorme enormement ensemble ensuite entendu entre envie episode epoque equipe espere essaie essayer est etaient etais etait etant etat etats ete etes etre euh eux evidemment exactement exemple existe experience explique expliquer extremement face facile facon faire fais faisait fait faites famille faut femme fil fin finalement fini finir fois fonctionne fond font force forcement forme fort fou francais france franchement garde garder general genre gens grace grand grande grandes grands gros grosse guerre habitude haut hein heure heures histoire homme hui ici idee ils image important importe impression incroyable instant interessant interesse interieur jamais jeu jeune joue jouer jour journee jours jusqu juste justement laisse laisser lance laquelle lequel les leur leurs lien lieu ligne liste loin long longtemps lors lui main maintenant mais maison mal malgre malheureusement maniere manque marche marque meilleur meilleure meilleurs meme memes merci mes mesure met mets mettre mieux milieu millions minutes mis mise mode moi moins mois moment moments mon monde monte montre montrer mort mot moyen musique niveau nom nombre non nos notamment notre nous nouveau nouveaux nouvelle nouvelles nuit numero objectif ont ouais oublie oui par parce pareil parfait parfois paris parle parler parmi part parti partie partir partout pas passe passer pays peine pendant pense penser perdre perdu periode permet personne personnes petit petite petites petits peu peur peut peuvent peux place plaisir plan plein plupart plus plusieurs plutot point porte pose poser possible pour pourquoi pourra pourrait pourtant pouvait pouvez pouvoir prefere premier premiere premieres premiers prend prendre pres presente presque pris prix probleme problemes prochaine produit projet propose propre public puis puisque puisse qualite quand quatre que quel quelle quelqu quelque quelques question questions qui quoi raison rapidement rappelle rapport realite regarde regarder rend rendre rentre rentrer reponse reste rester retour retrouve retrouver reussi revenir revient rien role sais sait sans sauf savoir selon semaine semaines semble sens sera serait serie ses seul seule seulement simple simplement sinon situation societe soir soit son sont sort sorte sorti sortie sortir sous souvent suis suite suivre sujet super sur surtout systeme tant tard tellement temps terme termine terre tes tete titre toi tombe ton top tot totalement touche toujours tour tourne tous tout toute toutes train travail travers tres trois trop trouve trouver truc une utilise utiliser vais vas venir vers version veulent veut veux video videos vie vient ville vite vivre voila voir vois voit vont vos votre voulez vous vrai vraie vraiment vue",
			"abandonne abonner accepte accepter acces accompagne achat achete action actions activite actualite actuelle actuellement affaire affaires affronter afin agit agreable aider aiment aimerais aimes aimez ajoute allais alle allemagne ambiance ambition ameliorer amene americain americaine ami amour analyse ancien ancienne anciens and anglais aout apparait appareil appel appelait appele appeler apporte apporter apprecie apprend apprendre appris approche arme armee armes arriere arrivee arrivent arrives art artistique aspect attaque attaquer atteindre atteint attend attendais attendait attendant attendent attendez attends attendu attente attire aupres auquel auraient aurez autrement avancer avantage avenir aventure avion avons avoue avril ayant bande barre bataille bateau battre beaute beaux belles bienvenue bilan bizarre blanc blanche bois boite bonheur bonjour bonus bord bosse boucle bouge bouger boulot bouton bras bruit budget bureau business cache cadre calme camera camp campagne cap capables capacite carrement carriere carte cartes casse casser categorie celles cense centaines centre certaine certes cerveau cesse cetera chambre champ chances changement charge chat chaud chef chemin cheveux chier chiffre chiffres choisi choisir chute ciao ciel cinema cite citer city classe cle club code coin combat commencent commentaire commentaires commun communaute compagnie compare complet complexe comprend comprends compter comptes con concept concernant concerne conclusion condition conditions confiance confirme connais connaissance connaissent connaissez connaitre connus conscience conseil conseille considere constamment construction construire construit contact content contenu contexte contraire contrairement contrat controle convaincu cool correspond cotes coupe couper couple coups courant course court coute creation crise critique croire croise croit cru cuisine culture curieux danger dangereux date davantage debat decembre decider decision decisions declare decouvert decouverte decouvre decu defaut defendre dehors demain demandent demi depasse depend deroule description desole desormais dessous detail details deteste deuxeme devait developpe developpement developper deviennent devoir devrait dieu difference different differente difficulte dimension dingue dirais direct direction disais disait disant discours disons disparaitre disparu disponible distance dites dizaine dizaines dois doivent dollars domaine dommage don donnees donnent dos double droite drole dur dure duree durer eau echange echec echelle ecole ecoute ecouter ecoutez ecran ecrire ecriture education effectivement efficace effort efforts element elements eleve eleves eloigne emission emotion emotions empeche endroit energie enfance enfant enleve enquete entend entendre entends entier entiere entierement entoure entree entreprise entreprises environ environnement envoie envoye envoyer episodes equilibre equipes erreur espace espece espoir esprit essaye essentiel estad estime etape etrange etudes europe euros evenement evenements evident eviter evolue evolution evoque excellent exceptionnel explication explorer explose exploser exterieur extraordinaire extreme facilement faible faisais faisant faite faits fallait falloir fallu fameuse fameux fan fans fasse fatigue faudra faudrait faute faux femmes fera ferait ferme fete feu fevrier fille film films fils final finit fixe folle fonction forces format formation forte forts fous frais francaise frappe frere freres froid fur futur gagne gagner game garcon gars gauche geant generale generalement generation generations genial gerer gestion globalement google gorge gout gratuit grave grognement grosses groupe gueule guillemets habitants hasard hate haute hauteur heros hesite hesitez heureusement heureux hier histoires historique hiver hommes honnete honnetement horreur hors hotel humain humaine humains hyper idees identite ile images imagine immediatement immense impact implique importance importante importantes impossible impressionnant inconnu influence information informations inspire instagram installe installer integre intelligence interessante interet internet interview inverse invite janvier jean jeunes jeux joueur joueurs juge juillet juin jusque justice kilometres lancement lancer langue large largement lendemain lesquelles lesquels leve lever liberte libre lie liens lignes limite limites lire lis lit litteralement livre livres logique loi longue longues lorsqu lorsque louis lumiere machine magnifique mai mains maintenir maitre maitrise majorite malade man mange manger marcher mari marie marques marrant mars matiere matin mauvais mauvaise mauvaises max maximum mec mecs medias meilleures melange memoire menace mene mer merde mere merite message methode metier mettait mettent midi milliards milliers million mine minimum mission modele modeles moderne moindre moitie mondiale monsieur montagne monter morts mots mourir mouvement moyenne moyens mystere nature naturel naturellement necessaire neuf new nez noel noir nombreuses nombreux nomme noms nord normal normalement note notes nouvel novembre nul objet oblige observe obtenir occasion occupe occuper octobre officiellement offre offrir ombre one ordre organisation organise organiser original origine oublier oubliez ouf ouvert ouvre ouvrir papier parait parallele parcours pardon parents parfaitement parlais parlait parlant parlent parlera parles parole partage partager participe participer particulier particuliere particulierement parties passage passant passee passent passes passion passionne paye payer peau pensais pensait pensee pensent penses pensez perd pere performance permettent permettre permis perso personnage personnages personnel personnellement perte phenomene photo photos phrase physique piece pied pieds pierre pire places plait planete plans plateforme plateformes pleine plonge plu podcast poids points politique porter portes positif position possede possibilite possibilites poste potentiel potentiellement pourraient pourrais pousse pousser pouvais pratique precis precise prends prenez prennent prepare preparer presence present presenter president presse pression pret prete preuve preuves prevu principal principe prise prison prive pro probablement prochain prochaines proche proches production produire produits profite profiter profond profonde profondement profondeur programme projets propos proposer propres proteger publie puisqu puissance puissant pur quantite quasiment quels quete quitte quitter quotidien raclement raconte raconter raisons ramene ramener rapide rappeler rapproche rare rarement rares rate reaction realise realiser recemment recevoir recherche recherches recit recompense recu recupere recuperer reel reelle reellement refaire reference reflechir refuse regard regardes regardez region regle regles regulierement rejoindre relation relations remarque remettre remonter remplacer rencontre rencontrer rendez rends rendu repartir repas repete repond repondre reponses reprend reprendre represente reseau reseaux reserve resoudre respect responsable ressemble ressenti restent restes resultat resultats resume retard retenir retourne retourner retours retrouves reussir reussite revanche reve revele revenu revoir riche rire rires risque roi rouge route royaume rue rythme sachant sacre saint saison salle salut sang sante sauver savais savait savent savez scenario scene scenes science second seconde secondes secret securite sein sensation sent sentiment sentir septembre series serieux seront sert service servir seuls siecle signe site situations six social sociale sociaux soi soient soin soiree sol soleil solide solution sombre somme sommes sortent sorties sortis souci souffle souhaite source soutenir soutien souvenir souviens sport stade star strategie structure studio style succes sud suffisamment suffit suit suivant suivante suivent suivi sujets surement surface surpris surprise sympa sœur table tableau taches taille talent tandis tape taper technique techniques technologie tel tele telephone telle tendance tenir tente tenter tenu terminer terrain terrible test teste tester the theorie tiens tient tire tirer tomber total totale toucher tourner trace traite tranquille transforme transformer travaille travailler traverse traverser triste troiseme troisieme trompe trouvais trucs tuas tue tuer type ultra unique uniquement unis univers utile utilisation vacances vachement valeur vaut vecu veille vend vendre vendredi vendu vente venu veritable verite verra vert victoire vide viennent viens vieux village violence violent vis visage vision vit vitesse vivant vivent voici voie voire voiture voix vol volonte voulais voulait vouloir voulu voyage voyez vrais yeux youtube zero zone zones œil œuvre",
			"abandonner abonne abonnement abonnes abonnez aborde aborder abri absence absolu absolue acceder accelerer accent accessible accident accompagner accomplir accorde accroche accrocher accueillir accumule accuse achetes acquis acte actes acteur acteurs actif active activer activites actuel adaptation adapte adapter administration adresse adulte adversaire adversaires affiche affirme affirment affronte afrique agence agent agents ages agir agissait aides aient aille aimais aimer aimerait aise ajouter alcool alentours alerte alex algerie aligne all allaient allant allee allemand allemande alles alliance allie allies allons allume amazon ambitieux ambitions ame ameliore amener americaines americains amerique amie amitie amoureuse amoureux ampleur amuse amuser analyser anciennes ancre anecdote angle angleterre angoisse animal animation animaux anime animes anniversaire annoncee annoncer annonces apercu apparaissent apparaitre appareils apparemment apparence apparition appartement appartiennent appartient appelee appellent apple application applications applique apprecier apprends apprennent apprentissage apprete appuie appuyer arbre arc architecture argument arguments arret arretes arrivais arrivait arrivera arrivez arsenal article artificielle artiste artistes arts asie aspects assassin assemblee assis assistant assister association associe assume assumer assurance assure assurer atmosphere attache attaques attentes attirer audience audio auditeurs augmente augmenter auparavant aurai auras auront aussitot auteur authentique automatique automatiquement automne automobile autonome autonomie autorites autrefois auxquels avancee avancees avancent aventures avere aviez avions avocat axe ayez baisse baisser balade balance balancer balle balles ballon bancaire banque bar barriere bascule bases basse bat batailles batterie batteries battu bebe bel besoins bete betises big billet bisous bizarrement black blague blagues blancs blesse blessure blessures bleu bleus bloc bloque boire boites bordel boss bosser bouche bouffe boule bouquin bourse box branche bravo brillant brillante brise britannique brule bruler bus buzz cacher cadeau cadeaux cadres cafe calcul calendrier call cameras canada canal capacites capitaine capital capitale capte capture caractere carburant carre cartonne case cases casting catastrophe catastrophique categories catholique ceci ceder celebre celebres central centrale cependant cercle certainement certitude chacune chaines chaleur challenge champions champs changements changent chaos chapitre charges charles charme chasse chateau chaude chauffe chauffer chefs chemins cherchait cherchent cherches chercheurs cherie chers cheval chevaux chiant chien chine chinois choc choisis choisit choper choque chouette cible circonstances civilisation claire claque classement classes classiques cles cliches client clients climat cliquer cloche clos clubs coach codes coffre coherent coince colere collaboration colle collectif collegues colossal com combats combattre comedie comite commande commencait commences commerce commercial commis commune communication comparaison comparer competences competition complete complexes compliquee comportement compose composition comprehension comprenez comprennent comte concentre concentrer conception conclure concours concret concretement concu concurrence concurrents condamne conducteur conduire conduit conduite conference confie confier confirmer conflit confort confortable confronte confronter connaissais connaissait connecte conneries connexion connue conquete consacre conscient conseiller conseils consequence consequences consequent conserve conserver considerer consiste console consoles consommation consomme consommer constante constate constructeurs construite contacte contenant contente contents contenus contient continent continuent continuite contribue controler convaincre conversation conviction copains copie correctement corriger cou couche coucher coucou coule couleur couleurs couloir coupable cour courage courir couronne courses courte cout couter couvert couverture covid crane createur createurs creature creatures credit creee crees creuse creuser cri crime critiquer critiques croiser croissance croyais croyait croyances croyez cul culpabilite culte cultures curiosite cycle dame dangereuse danse dark david day deal debarque debarrasse debats debattre debloquer debout debute debuts decede decennies deception deces decident decisif declaration declenche declencher decor decouvertes decouvrent decrit dedie defaite defauts defense defenseur defi definition definitive definitivement defis degage degats degre degres degueulasse delire demandait demandes demarre demarrer demeure dents depasser depense depenser depenses deplace deplacement deplacements deplacer depose derange descend descendre desert design designe desir dessin dessine destin destination destine detache determination determine determiner detour detruire detruit dette deuil devaient devais developpeurs devenue devenus devez deviendra devienne deviens devra devrais diable dialogue dieux differemment difficiles diffuse dimanche diner dira dirait directeur dirige dirigeants diriger diront disaient discipline discussion discussions discute discuter dise disney disparait disparition dispo disponibles dispose dispute divers divertissement divise division dix docteur documentaire doigt doigts domicile donnait donnes donnez dormir dort dossier dote douce doucement douleur douter doutes doux dragon dramatique drame drogue droits duo durant dynamique eaux ecart echappe echapper echecs echo echoue eclate ecoles economie economique economiser ecosysteme ecoutent ecrans ecrase ecraser ecrite edition effets effondre eglise ego electricite electrique electriques elevee elever elite eloigner elu embrasse emissions emmanuel emmene emmener emotionnel empecher empereur empire emploi employe employes emporte emu enchaine enchainent enchainer end endroits enerve enf enfer enferme engage enjeux enlever ennemi ennemis enormes enqueter enqueteurs enregistre entourage entourent entraine entrainement entrainer entrent entrepreneur entrepreneuriat entrer entretien envers envies epaules epee epouse epreuve epuise equivalent erreurs espagne espagnol especes esperant esperer esprits essai essayent essayes essence esta estadire esthetique etabli etage etapes etoile etoiles etonnant etonne etranger etranges etres etude etudiant etudiants etudie etudier europeen europeenne europeens eventuellement evidence evidente evite evoluer exact exagere excellente excellents exception exceptionnelle excuse excusez execute execution exemples exercice exigeant existait existence existent exister expedition experiences expert experts explications exploration explore explosion expose expression exprimer extrait fabrique fabriquer facebook faciles facilite faconne facons faibles faiblesse faiblesses failli faim faisaient familial familiale familles fantastique fantasy fascinant fausse faveur fenetre fer ferai fermer fermes festival fetes fiable fiche fiction fidele fidelite fier figure file filles filme filmer filtre finale finance financer financier financiere finis finissent fit fixer flammes flotte flou fluide focus foi folie folles fonce fonctionnement fonctionnent fonctionner fondateur fonds foot football for forcer foret former formes formidable formule fortement fortes fortune foule fournir fout foutu foyer fragile franc francaises francois francs frapper froide front frontiere frontieres fruits frustrant frustration frustre fuir fuite full fun furieux fut future futurs gagnant gagnent gagnes galere gameplay gamin gaming gamme garcons gardant gardes gardien gare gate gaz gen genere generer genereux generique geniale genie gentil gere geste gigantesque glace glisse global globale gloire gouvernement grandi grandir grandit graphique gratuite groupes gta guerres guerriers guide guillaume habite habitudes habitue habituellement haine heritage heroine heur historiques hommage honneur honte hop hopital horizon horrible house hugo huit humaines humanite humour hype hypothese ideal identifie identifier ignore illustre imaginer imagines imaginez immediat importants impose imposer impots impressionne inattendu incapable incarne incident incroyables inde independance independant independants indice indique indispensable industrie info informatique informe infos inquietant inquietante inquiete inquietez inscrire inscrit insiste inspirer instable instants insupportable integralite integrer intellectuel intelligent intelligente intense intensite intention intentions inter interaction interactions interdit interessantes interessants interessent interesser interesses interets interieure international internationale interne interprete interroge intervention intrigue intro invente investi investir investissement investissements investisseurs invisible invitation invites iphone ira isole issue italie itineraire jambes james japon japonais japonaise jardin jaune jesus jeter jette jeudi jeunesse job john joie joli jones jouait jouent joues journal journaliste journalistes journaux journees jugement juger julien jure justifie justifier kiff kiffe kiffer laboratoire lac lache lacher laissant laissent laisses laissez lait lancee lances langage leader lecon lecture legendaire legende leger legere legerement legitime lent lentement let lettre lettres lia liberation libere liberer licence liee lies lieux life lignee ligue like liker limiter liquide live locale locaux logement logiciel lois londres longs longueur los lot lourd lourde love lumieres lundi lune lunettes lutte luxe lycee lyon machin machines magasin magie magique magnifiques mail maisons maitriser majeur majeure maladie malaise malheureux malin maman manieres manifeste manquait manquer map marc marchait marches mardi marge mariage marine mario marketing marquer marre marseille marvel masque masse massive mat match matchs materiel mature mecanique mecaniques mechant mechants medecin medecins media membre membres menaces mener mental mentale mention mentionne mentir mercredi merveilleux messages messe mesures meta methodes metres mettant mette mettez mettrai meuf meurt meurtre mexique michael michel micro milan milieux militaire militaires milliard mini ministre minuit minute miracle miroir mises missions mix mobile moche modernes mondes mondial monstre monstres monstrueux mont montage montagnes montant montee montrent montres moral morale morceau morceaux morte moteur motivation motive mouvements multiples mur murs musiques musk mysteres mysterieuse mysterieux naissance naitre napoleon narration national nationale naturelle navigation navire neanmoins necessairement necessaires necessite nee negatif negocier neige net netflix nettoyer news nintendo niveaux noire noirs normale noter notion nourrir nourriture nouveaute nouveautes nuance nuits nulle numerique objectifs objets obligatoire obscur obscure observer obsession obtenu obtient occident occurrence ocean odeur off offert office officiel officielle offrent offres open operation operations opportunite opportunites oppose opposition optimiser option options optique orange ordinaire ordinateur oreille oreilles orient oriente originale origines ose ouest outil outils ouverte ouverture page pages pain paire paix palais panique papa paquet paraitre parc parcourir parenthese parfaite parisien parisienne parlons pars partenaire partent particularite partis parvient pass passages passait passees passez passionnant pate patience patient patron pattes paul pause pauvre payes pencher pensees pepite perce perdent perds perdue performances performant periodes permanence permettait permettant permettra personnalite personnalites personnelle personnelles perspective persuade pertinent pese pete peter peuple peuples phare phase philippe philosophie phrases physiquement physiques pic pieces piege pile pilote pique pires pis piste pistes pitch placer plage plaire plante plantes plat playstation pleinement pleurer plonger pluie poche podium poil pointe police politiques pompe pont pop populaire population port portait portee poses positifs positions positive possibles post postes pot pote potes pouce pouces pourcentage pourras pourrez pourront poursuit poursuivre pouvaient pouvoirs pratiquement pratiques pre precedent precedente precedentes precedents precieux precisement preciser precision preferee preferes premium prenait prenant prendra prenne preparation presentation presentes presents preserver prets prevue prime prince principale principalement principales principaux printemps priori priorite prises privee probable problematique proces processus prochains professeur professionnel professionnelle professionnels profil profils profit profondes progres progresse progresser progression progressivement prolonge prolonger promesse promet promis promo promotion proposition proprietaire protection protege prouve prouver provoque provoquer proximite psychologique pub publics publique puissante puissants puissent pure purement putain qualifier qualites quant quartier quasi queen queil quelles quiconque quinzaine racheter racontent radio rage rajoute rajouter ramasse rang range rapides rappel rapporte rapports rassure rassurer rater rattrape rattraper ravi reagir real realisateur realisation realiste rebondir recent recente recette recits recois recoit recoltes recommande recommencer reconnais reconnait reconnaitre reconnu reconstruire record recrute recruter recul red reduire reduit refait referme reflexe reflexion refusent regale regardais regardait regardant regardent regime regions regler regne regrette regulier reine rejoint relance relancer relativement releve relever relie religieuse religion remake remarquer rembourser remercie remercier remet remets remis remise remonte remplacant remplace rempli remplir remporte rencontres rendait rendent renforcer rentable rentree rentres reparler reparlera repart repere reperer repeter repondu repose reposer repousse reprends representer repris reprise reprises reproche reprocher reproduire republique reputation resistance resiste resolution respecte respecter respirer responsabilite responsables ressemblait ressemblent ressembler ressent ressentir ressort ressortir ressources restait restant restaurant restera resumer retenu retire retirer retraite retro retrouvent reunion reussis reussissent reussit reveille reveiller revelation reveler revenue revenus rever reves reviendra reviennent reviens revolution revu richard riches richesse rigole rigolo ring risques riviere robert roles romain roman rond rose roues rouges roule routes routine royale rpg rues rumeur rumeurs rupture russie sable sac sache sachez sacrifier saga saisir saisit saisons salaire salaires sale salles salon salue samedi saoule satisfaction satisfaisant satisfait saura saut saute sauter sauvage sauve savaient scientifique scientifiques seance seche secrets secteur sejour sel selection selectionne semblait semblant semblent semi sensible senti sentiments sep separe separer sequence sequences ser serai seraient serais seras serez serieusement serpent serre servent servi services seules severe siecles siege signal signale signature signer signes signifie silence similaire similaires simples sincerement sites situe sociales societes soigne soirees soirs sois solaire soldat soldats solo solutions sombres sommeil sommet sonne sors sortant sortira soucis soudain soudainement sources sourire souris soutenu souvenez souvenirs souvient soyez space spatiale special speciale specialement specialiste specifique spectacle spectaculaire spoiler stabilite stable stars start station statut steam steve stop story strategique stress strict structures studios subi subir sublime succession suffisant suisse suivants suivez superbe superieur supplementaire supplementaires supporter suppose sure surprenant surprendre surprises surveillance surveiller survie survivre switch symbolique sympas sympathique systemes sœurs tac tache taf tapis tas taux team tech techniquement technologies technologique television telles tels temoignages temoin temoins temperature tempete tenait tendre tendu tension tentative tenue termes terminee terres terreur terrifiant territoire tests tetes texte textes theatre theme themes thomas tiennent tiers tiktok time timing tir titres tombee tombent tombes tort tournage tournee traces tradition traduire tragique trahison traine traitement traiter trajectoire trajet tranche trancher tranquillement transition transmettre transmission transport travaillait travaillent travaux trentaine tresor tribunal triple tromper trone trophee trou trouvait trouvent trouves trouvez trucl twist twitch twitter types typiquement ultime unes uni union united universite uns urgence usage utilisee utilisent utilises vague valable valeurs vallee van vaste vehicule venait venez vengeance venger vent ventes ventre venue venus verifie verifier veritablement verre verrez verse verser versions versus vetements via vibe victime victimes victoires victor vides vieille viendra vienne vies vif villages villes vin vingtaine visages vise visibilite visible visiblement visibles visite visuel visuellement vivait vivante vive voi voient voisin voisins voitures volant vole voler volontairement volume vote voter voudrais voudrait voulaient voyager voyages voyageurs voyais voyait voyant vraies vues waouh war weekend west world wou xbox york you œuvres"
		],
		en: [
			"able about above absolutely across actually after again against age ago ahead all almost along already also always amazing amount and another any anyone anything are aren around ask away back bad based basically beautiful because become been before behind being believe below best better between big biggest bit black both break bring brought build building built but call called came can care case certain change channel check city clear close come comes coming comments completely control cool could couldn couple course crazy create cut day days deep definitely did didn different does doesn doing don done down during each earlier early easy eight either else end ended enjoy enough entire especially even ever every everybody everyone everything exactly example experience face fact family far fast favorite feel feeling feels felt few figure final finally find fine first five for form forward found four free friends from front full fun further future game gave get gets getting give given giving god goes going gone good got great guess guy guys had half hand happen happened happens happy hard has have haven having head hear heard heart help her here hey high higher him his history hit hold home honestly hope hour hours house how huge human idea imagine important including incredible inside instead interesting into isn its itself job just keep kept kind knew know known knows last later learn least leave left less let level life light like line list literally little live living long longer look looked looking looks lost lot love loved low made main make makes making man many massive matter may maybe mean means middle might million mind minutes modern moment money months more most move moving much music name near need needs never new next nice night not nothing now number obviously off often okay old once one ones only open order other our out outside over own part past pay people perfect person personal pick place play playing please point possible power pretty probably problem put putting question quick quickly quite rather read real really reason remember rest right room run running said same saw say saying says second see seeing seem seems seen sense set seven she short should show shows side similar simple since single six small some someone something sometimes soon sort sound sounds space start started starting stay still stop stories story straight strong stuff such super sure system take takes taking talk talked talking team tell than thank thanks that the their them themselves then there these they thing things think thinking third this those though thought three through throughout time times today together told too took top towards tried true truly try trying turn two type under understand until use used using usually version very video wait want wanted was wasn watch watching water way ways week weeks weird well went were what whatever when where whether which while white who whole why will with within without won work worked working works world worth would wouldn wrong yeah year years yes yet you your yourself",
			"ability absolute access according account act acting action active actual add added adding advanced agree air alive allow allowed alone alongside although america american among ancient animal announced answer answers anybody anymore anyway anywhere apart app apparently apple appreciate approach area areas argue art aside asked asking ass attack attention available average avoid aware awesome baby background bag balance ball bar barely base basic battle beat became becomes becoming bed began begin beginning believed bell beyond bigger blood blue board body book books born bottom bought box boy brain brand breaking bridge bright brilliant bringing brings broke broken brother brothers bunch burn business busy button buy calling calls camera cannot capable car card career carry carrying cases cast catch category caught cause center central century certainly challenge chance changed changes changing character characters charge chat child children china choice choose christmas class classic clean clearly clears click closer club coast code cold color combined comfortable comment common community companies company compared complete complex complicated computer concept connect connected connection consider considered considering constantly content context continue continues conversation core corner correct cost count country cover covered created creates creating creative credit critical cross culture curious current currently cuz dad daily damage damn dangerous dark data date daughter dead deal dealing death decade decades december decent decide decided decision decisions deeper deeply defense depending depth describe description deserves design designed despite detail details developed development die died difference difficult direct direction directly discovered distance dog door double doubt draw dream drive driving drop dropped dry dude due dying dynamic earth easier easily east eat eating edge effect effort elements emotional ending ends energy english enjoyed enjoying entirely environment episode era escape essentially europe event events eventually everywhere evidence evil exact excellent except excited exciting exist expect expectations expected expecting expensive experienced experiences explain explore extra extremely eye eyes failed fair fall falling falls familiar famous fan fans fantastic fantasy faster father fear feature features february feet fell field fight fighting filled film finding finish finished fire fit flat floor flow focus focused follow followed following food foot force forced forest forever forget forgot former forth fourth fresh friend fully funny games general generally generation genuinely giant girl gives glad goal gold golden gonna google gotten government grab grand greatest green grew ground group grow growing growth guard hair hands happening harder hasn hate health hearing heat heavily heavy held hell hello helped helping helps hidden highest highly hill himself hits holding holds honest hopefully hoping horror hot however humans hundred hundreds ideas image immediately impact impossible impressive include included incredibly individual industry information initially insane inspired intense interest interested internet involved island issue issues james january john join journey jump keeping keeps key kick kid kids kill killed killing kinds king knowing knowledge lack lake land language large larger largest late latest laughter launch launched law lead leading leads learned learning leaves leaving led levels lie liked likely likes limited lines link listen listening lived lives local locked lose losing loss lots loves lower machine mad magic major managed map march mark market mass match material matters meaning meant media meet meeting members memory men mention mentioned met metal mid miles mine minute miss missed missing mission mix mode model mom moments month morning mostly mother mountain moved moves movie movies multiple must myself mystery named names narrative natural nature nearly necessarily needed news nine nobody non none normal normally north note notes notice noticed nowhere numbers obvious ocean odd offer offers office official older online onto opened opening opinion opportunity opposite option options original originally others otherwise overall page paid pain paper parents park particular particularly parts party pass passed passing path paying peak per perfectly performance perhaps period personally perspective phone physical picked picking picture piece pieces places plan planet planning platform played player players plays plenty plot plus podcast points political poor pop popular position positive possibly post potential potentially powerful pre present press pressure previous price pro problems process product production progress project promise proper protect prove public pull pulled pure purpose push pushed puts quality questions quiet race raised ran random range rare rate reach reached reading ready reality realize realized reasons recent recently recommend record red region regular related relationship relatively release released remains report research respect result results return reveal review rich ride ridiculous ring rise risk river road rock role roll rough roughly round rule rules runs sad safe safety sat save scale scene scenes school science screen sea season seat seconds secret section seemed self sell selling send sent separate series serious seriously service sets setting several shape share shared shift ship shoot shot shouldn showed showing sick sides sign significant signs simply sit site sitting situation size skin sky sleep slightly slow slowly smaller smart snorts social society soft software sold solid somebody somehow somewhat somewhere son song sorry soul source south speak speaking special specific specifically speed spend spending spent split spot spread square stage stand standard standing stands star stars starts state states step steps stick stone stood stopped store strange street structure struggle stuck studio stunning stupid style subscribe success successful suddenly summer sun support supposed surface surprise surprised surprising survive sweet switch systems table taken taste teams tech technically technology telling tells term terms terrible test testing theme theory thinks thoughts thousand thousands throat throw tiny title ton tools total totally touch tough town track trade traditional train travel tree trip trouble trust truth turned turning turns twice types ultimately understanding unfortunately unique united universe unless unlike upon useful uses value various vast versus vibe videos view visit voice waiting wake walk walked walking wall wants war warm watched weather weight welcome weren west western whenever whose wide wife wild willing win window winning winter wish woman women wonder wonderful word words worried worry worse worst wow write writing written wrote york young younger youtube zero",
			"aaron abandoned abilities accept accepted accessible accident accidentally accounts accurate achieve actions actively activities activity actor actors acts addition additional address adds admit adult adults advance advantage adventure adventures advice aesthetic affect affected afford afraid africa afternoon afterwards agency agent agents ages aggressive agreed alert alex alien allowing allows alternative amazon ambition ambitious americans amounts analysis angel angle angles angry animals animated animation anime announcement annoying answered anthony anti anticipated anxiety anytime anyways apartment appeal appear appearance appeared appears apply approached approaching apps april arc architecture arguably argument arm armor arms army arrive arrived article artificial artist artists asia asian asks asleep aspect aspects associated assume assumed ate atlantic atmosphere attached attacked attacking attacks attempt attempts attract audience audio august australia author authority auto automatically award awards awful awkward backed badly balls band bang bank banks bare bars basis bat battery battles bay beach bear beast beaten beating beats beautifully beauty beef begins behavior belief believes beloved ben beneath benefit benefits besides bet bill billion bird birds birth bite bits bizarre blade blame blast blend blew blind block blocks bloody blow blowing blown blows boat bodies bond bone bones bonus boom border boring boss bother bound bowl boys brands breaks breath breathe breathing brian brick brief briefly british bro broad brown brutal bucks budget buildings builds buried burned burning bus businesses buying bye calendar california calm cameras camp campaign canada cap capabilities capacity capital captain capture captured carbon cards careful carefully cares carried carries cars carved cash castle cat caused causes causing cave cell centers centuries ceo chain chair challenges challenging chances channels chaos chaotic chapter charged charges charging charm charming chase chasing cheap cheaper checked checking chemistry chest chicken chief childhood chill chilling chinese chip chips choices chose chosen chris christian church cinematic circle circumstances cities civil civilization claim claimed claims clarity clever cliff climate climb climbing clip clips clock closed closely closest closing clothes cloud clubs clue coach coffee collect collecting collection college colorful colors com combat combination combine comedy comfort commercial committed communication communities compact compare comparing comparison compelling compete competing competition competitive completed components concern concerned concerns conclusion condition conditions confidence confident confirmed conflict confused confusing connecting connections consequences consistent consistently console conspiracy constant construction consumer contact contain continent continued continuing contrast controlled controls controversial conversations convinced cook cooked cooking copy corners correctly costs counter counting countries counts court covering covers cozy crack craft crap crash creation creator creature creatures credits creepy crew crime crimes criminal crisis criticism crossed crowd crown crucial cry crying crystal cultural cultures cup customer customers cute cuts cutting cycle dance dancing danger darker darkness dates dating david dawn deadly deals dear deaths debate debut decides deck declared dedicated default defend defensive define degree delayed delicious deliver delivered delivering delivers delivery demand demon dense department depends described describing desert deserve deserved designs desire desperate desperately destination destroy destroyed detailed detective determine determined devastating develop developer developers developing device devices devil dialogue dies differently difficulty dig digging digital dinner directions director disagree disappear disappeared disappointed disappointing disappointment disaster discover discovery discuss discussed discussion disease display distant distinct disturbing dive diverse divided dna doctor dogs dollar dollars dominated doom doors download dozens drag dragged dragon drama dramatic drawing drawn dreams dressed drew drink drinking driven driver drivers drives dropping drops drove drug drugs dual dumb dust duty dynamics earn earned ears ease easiest eastern eaten echo economic economy edges editing edition effective effectively effects efficiency efficient efforts eggs egypt electric electricity element elite email emerged emergency emotion emotionally emotions empire employees empty encounter endless enemies enemy engaged engaging engine engineer engineering engineers england enjoyable enormous ensure enter entered entering entertaining entertainment entry environments epic episodes equal equally equipment equivalent error escaped essential establish established estimated etc european evening everyday examples exception exceptional exchange exclusive excuse executed existed existence existing exists expand expanded expansion expedition experiencing experiment expert experts explained explaining explanation exploration explored explores exploring exposed extended extensive extent extraordinary extreme faced faces facing factor factory facts fail failure fairly faith fake fallen false fame families fancy farm fascinating fat fate fault favor favorites featuring fed feed feedback feelings fellow female fewer fiction fields fifth fights figured figures figuring fill filming films financial finds fingers finishing fired firm fish fishing fits fix fixed flag flash flavor flew flight flip floating flowers fly flying focusing folks follows footage football forces foreign forgotten formed forms formula fortune fought foundation founded founder frame france franchise frank frankly freak freaking freedom french frequently friday friendly friendship frozen fruit frustrated frustrating function gain gained gameplay gaming gap garden gas gasps gate gather gathered gear gemini generate generated generations generous genius genre genres gentle genuine george german germany ghost giants gift girlfriend girls glass global goals goat gods goodness gorgeous gosh grabbed grace grain granted grateful gravity gray greater greece greek grief grim gross groups grown grows guarantee guest guide guilty gun gut hadn halfway hall handed handful handle handled handling hang hanging hardest hardware harry hat hated haunting headed heading headlines heads healthy hearts heaven height helpful hero heroes herself hide hiding highlight highlights highway hilarious hills hire historical hitting hole holes holiday hollywood holy homes honey honor hook hooked hop hoped hopes horizon horrible horrific horse horses hospital host hotel houses huh humanity humor hung hungry hunt hunter hunting hurt husband hype ice iconic ideal identified identify identity ignore images immediate importantly impressed improve improved improvement incident includes increase increasing increasingly indeed independent india indie individuals industrial influence influenced initial injuries injury inner innovation insanely insight inspiration instagram instance instant instantly intelligence intelligent intended intentional interact interactions interactive interestingly interior internal international interview interviews intriguing introduce introduced introduction invented invested investment invited involves iphone iron islands italian italy items jack japan japanese jason jesus jobs joe joined joining joke jordan joy judge judgment juice july jumped jumping june justice kicking kidding killer kingdom kings kitchen knight knock knocked lab labor lady laid lakes landed landing lands landscape languages largely lasted lately laugh laughing launching laws lay layer layers laying leader leaders leadership league lean leaning lee leg legacy legal legend legendary legends legs length lens lesson lessons lets letter letters letting library lies lifetime lift lightning lights liking limit limits lineup linked links listed listened lists load loaded located location locations lock london longest loop loose lord lore loud lovely loving lowest luck lucky lunch luxury lying machines magical mainly mainstream maintain majority maker male manage management manager managing maps marked marketing markets marks marriage married mars marvel mary massively master masterpiece matches materials math max maximum meal meaningful meanwhile measure meat mechanical mechanics medical medicine medieval mediterranean medium meets mega member memorable memories mental mentioning mentions mess message messages messy meta method methods mexico mhm michael microsoft mike mile military milk millions minds mini minimal minor mirror missions mistake mistakes mixed mixture mobile models momentum monday monster monsters mood moon motion motor mount mountains mouth movement movements multi murder murdered museum musical mysterious myth naked narrow nation national native naturally navigate nearby necessary neck negative neighbor neighborhood neighbors neither nervous net netflix network newer newest niche nick nightmare nights noise nope nor northern nose nostalgia novel november numerous nuts object objective objects obscure obsessed occasionally october odds offered offering officially oil oldest ongoing opens operating operation opinions opportunities opposed orange ordered orders ordinary organization organized origin ourselves outcome overly overnight overwhelming owned owner owners ownership owns pace pacing pack package packed pages painful paint painted painting pair palace pan panic paris parties partner partners passes passion passionate patient pattern patterns paul pause peace perform performances performed performing periods permanent permission personality peter phase phenomenal phenomenon philosophy phones photo photos phrase physically picks pictures pile pit pitch placed plain plane planned plans plant plants plastic plate platforms pleasure plug pocket pointed pointing police policy politics pool population port portion possibility posted powered powers practical practice precise prefer premise premium prepare prepared preparing presence presented presents preserved president prevent previously prices pricing primarily primary prime prince prior prison private processing produce produced producer producing products professional profile program progression projects promised promising proof properly property protagonist protected protection proud proved proven provide provided provides providing proving psychological publicly published pulling pulls punishment purchase purely pushing puzzle quarter queen quest quietly quote racing radar radio rage rain raise raising rank ranked ranking rapid rapidly rarely rated rates rating raw ray reaches reaching reaction realistic realizing realm rear receive received recipe recognize recognized recommended recorded recording records reference reflection reflects refused regardless regret regularly relationships relative releases releasing reliable relief religious rely remain remained remaining remake remarkable remembered remind reminded reminder reminds remote remove removed replace replaced reported reports represents republic reputation require required requires rescue researchers resident residents resources respond response responsible restaurant retired returned returning returns revealed revealing reveals revenge reverse reviews revolution reward rhythm rice rid riding rights rising rival rivals rivers roads robert robot robots rocks rocky rolled rolling rolls roman romance romans romantic rome roof rooms roots rose route routes row royal rpg ruin ruins ruled rumors rural rush ryan sadly sake sale sales salt sam sample san sand satisfying saved saves saving scan scared scary scattered scenario schedule sci scientific scientists score scored scores scratch screaming script search searching seasons seats secrets secure security seek seeking seemingly sees segment sending sends senior sensitive sentence separated september sequel serial serve served services serving settings settle settled setup shadow shake shame shaped shares sharing sharp sheer sheet shield shifted shifting ships shirt shock shocked shocking shoes shooter shooting shop shopping shore shorter shortly shots shoulder shout shown shut sighs sight signal signed significantly silence silent silly silver simultaneously singing sister sisters sites sits situations sixth skill skills skip skull sleeping slice smallest smarter smash smell smile smith smoke smooth snow solar soldiers solo solution solve solved solving sometime songs sooner sorts souls sounded soundtrack sources southern spaces spain span spanish spark speaks species spectacle spectacular spin spirit spiritual spoke spoken sponsor sports spots spotted spring spy stable stack staff stages standards stated statement station status stayed staying stays steady steal steam stepped stepping steve steven sticking sticks stock stolen stones stopping stops storage storm storytelling stranger strategic strategy stream streaming streets strength stress stretch stretched stretches strike striking stronger strongest strongly struck structures struggled struggles struggling student students studied studies studios study subject substance successfully suck sucks sudden suffered suffering suggest suggested suggesting suggests suit sunday sunny supply supported supporting supposedly surely surprises surprisingly surrounded surrounding survival survived surviving suspect swear swing sword symbol tag tale talent talented talks tall tank tape target task tasks tastes taught teach teacher tear tears technical techniques teeth television temperature temple tend tension terrified terrifying territory testament tested tests texas text thankfully theater themes theories therefore thick thin thomas thoroughly thread threat threw thriller throne throwing thrown throws thus tie tied tier ties tight tik till timeline timing tip tired tok tom tomorrow tone tonight tons tool topic touched touching tour toward tower towns trace tracks trading tradition traffic tragedy tragic trail trailer trained training transfer transition transport trap trapped trauma traveling treat treated trees trend trial trick tricky tries trigger trilogy truck trusted tuesday tune tuned turkey twin twist twitter typical typically ultimate ultra unbelievable uncle uncomfortable underground underneath underrated understood underwater unexpected unfortunate union unit units universal university unknown unlock unusual upcoming update updated updates upgrade upper upset urban user users usual vacation valley valuable values van variety vehicle vehicles versions vertical via vibes victim victory viewers views village villain violence violent viral virtual visible vision visited visiting visual visually visuals voices volume vote vulnerable waited waking walks walls wanting warning wars wash washington waste waters wave waves weak wealth wealthy weapon weapons wear wearing web website wedding wednesday weekend weekly wet whatsoever wheel wheels whereas wherever whoa whoever whom widely wider wind windows wine wing winner wins wise witness woke wolf wondering wooden woods workers worlds worldwide wrap wrapped writer writers writes yellow yep yesterday yours zone zoom"
		]
	};

	var levels =   new Map();
	for (const [lang, tiers] of Object.entries(everyday_default)) {
		const known =   new Map();
		tiers.forEach((tier, i) => {
			for (const word of tier.split(" ")) known.set(word, 3 - i);
		});
		levels.set(lang, known);
	}

	var commonness = (word, lang) => isStopword(word, lang) ? 3 : levels.get(lang ?? "")?.get(word) ?? 0;

	var LETTER = /[\p{L}\p{N}]/u;

	var kinds =   new Uint8Array(65536);

	function eachWord(flat, visit) {
		let start = -1;
		for (let i = 0; i <= flat.length; i++) {
			const code = i < flat.length ? flat.charCodeAt(i) : 32;
			if ((kinds[code] || (kinds[code] = LETTER.test(String.fromCharCode(code)) ? 1 : 2)) === 1) {
				if (start < 0) start = i;
			} else if (start >= 0) {
				visit(flat.slice(start, i), start);
				start = -1;
			}
		}
	}

	var Vocabulary = class {
		entries =   new Map();
		seen =   new Set();

		size = 0;

		absorb(doc) {
			if (this.seen.has(doc)) return [];
			this.seen.add(doc);
			const mark = this.seen.size;
			const fresh = [];
			eachWord(doc.flat, (word) => {
				this.size++;
				const entry = this.entries.get(word);
				if (!entry) {
					this.entries.set(word, {
						total: 1,
						videos: 1,
						last: mark
					});
					fresh.push(word);
					return;
				}
				entry.total++;
				if (entry.last !== mark) {
					entry.last = mark;
					entry.videos++;
				}
			});
			return fresh;
		}
		words() {
			return this.entries.keys();
		}
		count(word) {
			return this.entries.get(word)?.total ?? 0;
		}
		videos(word) {
			return this.entries.get(word)?.videos ?? 0;
		}
	};

	var NOISE = new Set("musique music musica musik applaudissements applause applaus aplausos applausi rires laughter gelachter risas risate risos".split(" "));

	var SAMPLE = 300;

	function originals(docs, wanted) {
		const forms =   new Map();
		const every = Math.max(1, Math.floor(docs.length / SAMPLE));
		for (let i = 0; i < docs.length; i += every) {
			const { flat, raw } = docs[i];
			eachWord(flat, (word, start) => {
				if (!wanted.has(word)) return;
				const form = raw.slice(start, start + word.length);
				const seen = forms.get(word) ??   new Map();
				seen.set(form, (seen.get(form) ?? 0) + 1);
				forms.set(word, seen);
			});
		}
		return new Map([...forms].map(([word, seen]) => [word, [...seen].sort((a, b) => b[1] - a[1])[0][0]]));
	}

	var CUT = /^(?:jusqu|lorsqu|puisqu|quoiqu|presqu|quelqu|entr)$/;
	var isPlain = (word) => word.length < 4 || CUT.test(word) || /^\d+$/.test(word) || NOISE.has(word);

	function suggest(docs, vocabulary, limit = 12) {
		const languages = [...new Set(docs.map((d) => d.lang))];
		const least = docs.length > 1 ? 4 : 3;
		const frequent = [...vocabulary.words()].filter((w) => vocabulary.count(w) >= 2 && !isPlain(w) && !languages.some((lang) => isStopword(w, lang))).sort((a, b) => vocabulary.count(b) - vocabulary.count(a));
		const taken =   new Set();
		const ranked = [];
		for (const word of frequent) {
			if (taken.has(word)) continue;
			let count = 0;
			for (const form of inflections(word)) {
				if (!taken.has(form)) count += vocabulary.count(form);
				taken.add(form);
			}
			if (count < least) continue;
			const rarity = Math.log(1 + docs.length / vocabulary.videos(word));
			ranked.push({
				word,
				count,
				score: count ** .7 * rarity * Math.min(word.length, 9) ** .5
			});
		}
		const best = ranked.sort((a, b) => b.score - a.score).slice(0, limit * 6);
		const forms = originals(docs, new Set(best.map((k) => k.word)));
		return best.map((k) => {
			const text = forms.get(k.word) ?? k.word;
			return {
				text,
				count: k.count,
				score: k.score * (/^\p{Lu}/u.test(text) ? 1.6 : 1)
			};
		}).sort((a, b) => b.score - a.score).slice(0, limit).map(({ text, count }) => ({
			text,
			count
		}));
	}

	function related(docs, vocabulary, places, skip, limit = 10) {
		const byVideo =   new Map();
		for (const { videoId, line } of places) {
			const lines = byVideo.get(videoId) ??   new Set();
			for (let l = line - 1; l <= line + 1; l++) lines.add(l);
			byVideo.set(videoId, lines);
		}
		const langs = new Set([...byVideo.keys()].map((id) => docs.get(id)?.lang));
		const everyday = (word) => [...langs].some((lang) => commonness(word, lang) > 2);
		const near =   new Map();
		let nearTotal = 0;
		for (const [videoId, lines] of byVideo) {
			const doc = docs.get(videoId);
			if (!doc) continue;
			eachWord(doc.flat, (word, start) => {
				if (!lines.has(floorIndex(doc.offsets, start))) return;
				near.set(word, (near.get(word) ?? 0) + 1);
				nearTotal++;
			});
		}
		const allTotal = vocabulary.size;
		const rest = allTotal - nearTotal;
		if (!nearTotal || rest <= 0) return [];
		const part = (observed, expected) => observed ? observed * Math.log(observed / expected) : 0;
		const scored = [...near].filter(([word, count]) => count >= 2 && !isPlain(word) && !skip.has(word) && !isStopword(word) && !everyday(word)).map(([word, count]) => {
			const overall = vocabulary.count(word);
			const expected = nearTotal * overall / allTotal;
			return {
				word,
				count,
				score: count > expected ? 2 * (part(count, expected) + part(overall - count, rest * overall / allTotal)) : 0
			};
		}).filter((k) => k.score > 6.63).sort((a, b) => b.score - a.score).filter(({ word }, i, all) => !all.slice(0, i).some((k) => inflections(k.word).includes(word))).slice(0, limit);
		const forms = originals([...byVideo.keys()].flatMap((id) => docs.get(id) ?? []), new Set(scored.map((k) => k.word)));
		return scored.map(({ word, count }) => ({
			text: forms.get(word) ?? word,
			count
		}));
	}

	var SLICE = 12;
	var MOST_PER_VIDEO = 300;

	var MOST_OVERALL = 2e4;

	var SearchSession = class {
		emit;
		docs =   new Map();
		vocabulary = new Vocabulary();
		active;
		pumping;

		epoch = 0;
		constructor(emit) {
			this.emit = emit;
		}
		reset() {
			this.docs.clear();
			this.vocabulary = new Vocabulary();
			this.active = void 0;
			this.epoch++;
		}
		put(video, transcript) {
			if (!transcript.texts.length) return;
			const doc = toDoc(video, transcript);
			this.docs.set(video.id, doc);
			if (!this.active) return;
			if (this.active.ears.size) this.active.toHear.push(doc);
			this.active.toScan.push(doc);
			this.pump();
		}

		async open(videos, lang) {
			const { epoch } = this;
			const found = await readTranscripts(videos.map((v) => v.id), lang).catch(() =>   new Map());
			const known = {};
			if (epoch !== this.epoch) return known;
			for (const video of videos) {
				const transcript = found.get(video.id);
				if (!transcript) continue;
				known[video.id] = transcript.texts.length;
				this.put(video, transcript);
			}
			return known;
		}

		async add(video, transcript) {
			this.put(video, transcript);
			await saveTranscript(transcript).catch(() => {});
		}
		search(request) {
			const ears =   new Map();
			if (request.fuzzy) {
				for (const term of request.query.groups.flat()) if (term.kind === "word") ears.set(term.text, new Ear(term.text, this.vocabulary));
			}
			const docs = [...this.docs.values()];
			this.active = {
				request,
				ears,
				heard: false,
				toHear: ears.size ? [...docs] : [],
				toScan: docs.reverse(),
				compiled:   new Map(),
				sent: 0,
				started: false
			};
			this.pump();
		}
		compiledFor(active, lang) {
			let compiled = active.compiled.get(lang);
			if (!compiled) {
				const { query, options, refused, translations } = active.request;
				compiled = compile(query, options, query.groups.map((terms, i) => {
					const heard = terms.flatMap((term) => {
						const ear = active.ears.get(term.text);
						if (!ear || term.kind !== "word") return [];
						const variants = ear.variants().filter((v) => !refused.includes(v.text));
						return [splitMatcher(term.text), ...variants.map((v) => toMatcher({
							text: v.text,
							kind: "exact"
						}, options))];
					});
					const translated = (translations[lang]?.[i] ?? []).map((term) => toMatcher(term, options));
					return [...heard, ...translated];
				}));
				active.compiled.set(lang, compiled);
			}
			return compiled;
		}
		pump() {
			this.pumping ??= this.work().finally(() => {
				this.pumping = void 0;
			});
		}

		async settled() {
			while (this.pumping) await this.pumping;
		}
		async work() {
			for (;;) {
				await new Promise((r) => setTimeout(r));
				const active = this.active;
				if (!active || active.started && !active.toScan.length) return;
				const until = performance.now() + SLICE;
				if (active.ears.size) {
					if (!active.heard) {
						active.heard = true;
						for (const ear of active.ears.values()) ear.hear(this.vocabulary.words());
					}
					while (active.toHear.length && performance.now() < until) {
						const doc = active.toHear.pop();
						const fresh = this.vocabulary.absorb(doc);
						for (const ear of active.ears.values()) {
							ear.hear(fresh);
							ear.hearPairs(doc);
						}
					}
					if (active.toHear.length) continue;
					let changed = false;
					for (const ear of active.ears.values()) changed = ear.settle() || changed;
					if (changed) active.compiled.clear();
				}
				const results = [];
				while (active.toScan.length && performance.now() < until) {
					const doc = active.toScan.pop();
					const hits = searchDoc(doc, this.compiledFor(active, doc.lang ?? ""));
					if (!hits.length) continue;
					const kept = hits.slice(0, active.sent < MOST_OVERALL ? MOST_PER_VIDEO : 3);
					active.sent += kept.length;
					results.push({
						videoId: doc.meta.id,
						hits: kept,
						passages: hits.length,
						mentions: hits.reduce((n, h) => n + h.count, 0),
						score: hits.reduce((best, h) => Math.max(best, h.score), 0)
					});
				}
				this.emit({
					run: active.request.run,
					first: !active.started,
					results,
					variants: [...active.ears.values()].flatMap((ear) => ear.variants()),
					done: !active.toScan.length
				});
				active.started = true;
			}
		}

		languages() {
			const counts =   new Map();
			for (const { lang } of this.docs.values()) if (lang) counts.set(lang, (counts.get(lang) ?? 0) + 1);
			return [...counts].sort((a, b) => b[1] - a[1]).map(([lang]) => lang);
		}

		async absorbAll() {
			const docs = [...this.docs.values()];
			let until = performance.now() + SLICE;
			for (const doc of docs) {
				if (this.active?.ears.size) await this.settled();
				this.vocabulary.absorb(doc);
				if (performance.now() < until) continue;
				await new Promise((r) => setTimeout(r));
				until = performance.now() + SLICE;
			}
			return docs;
		}
		async suggest() {
			const { epoch } = this;
			const docs = await this.absorbAll();
			return epoch === this.epoch ? suggest(docs, this.vocabulary) : [];
		}

		async related(terms) {
			const { epoch } = this;
			const docs = await this.absorbAll();
			if (epoch !== this.epoch) return [];
			const compiled = compile({
				groups: [terms.map((text) => ({
					text,
					kind: "word"
				}))],
				excluded: []
			}, {
				whole: true,
				near: 1e400
			});
			const places = docs.flatMap((doc) => searchDoc(doc, compiled).map((h) => ({
				videoId: h.videoId,
				line: h.line
			})));
			const skip = new Set(terms.flatMap((text) => words(normalize(text)).flatMap(inflections)));
			return related(this.docs, this.vocabulary, places, skip);
		}
		async drop(videoId, lang) {
			await dropTranscript(videoId, lang);
		}
	};

	var DEFAULTS = {
		whole: false,
		fuzzy: false,
		translate: false,
		near: 30
	};
	var CLE = "tse:repere";
	function loadSettings() {
		let gardes = {};
		try {
			gardes = JSON.parse(localStorage.getItem(CLE) ?? "{}") ?? {};
		} catch {}
		return Object.fromEntries(Object.entries(DEFAULTS).map(([k, v]) => [k, typeof gardes[k] === typeof v ? gardes[k] : v]));
	}
	function saveSettings(settings) {
		try {
			localStorage.setItem(CLE, JSON.stringify(settings));
		} catch {}
	}

	function onSettings(listener) {
		addEventListener("storage", (e) => {
			if (e.key === CLE) listener(loadSettings());
		});
	}

	var momentUrl = (videoId, time, lead = 0) => `https://youtu.be/${videoId}?t=${Math.max(0, Math.floor(time - lead))}`;

	function quote(hit, max = 160) {
		if (hit.text.length <= max) return hit.text;
		const [from, to] = hit.marks[0] ?? [0, 0];
		let a = Math.max(0, Math.round((from + to) / 2 - max / 2));
		let b = Math.min(hit.text.length, a + max);
		a = Math.max(0, b - max);
		if (a > 0) a = hit.text.indexOf(" ", a) + 1;
		if (b < hit.text.length) b = hit.text.lastIndexOf(" ", b);
		if (from < a || b <= from) return hit.text.slice(from, from + max);
		return `${a > 0 ? "… " : ""}${hit.text.slice(a, b)}${b < hit.text.length ? " …" : ""}`;
	}
	var momentText = (hit, video, lead) => `« ${quote(hit)} »\n${video.title} — ${horloge(hit.time)}\n${momentUrl(hit.videoId, hit.time, lead)}`;

	var uploadsOf = (channelId) => `UU${channelId.slice(2)}`;

	async function patiently(job, signal) {
		for (let attempt = 0;; attempt++) try {
			return await job();
		} catch (e) {
			const kind = kindOf(e);
			if (signal.aborted || attempt >= 3 || kind !== "retry" && kind !== "offline") throw e;
			await new Promise((r) => setTimeout(r, 300 * 2 ** attempt));
		}
	}

	async function* listVideos(channel, { key, title }, read, signal) {
		let target = { listId: channel ? uploadsOf(key) : key };
		const raw = [];
		const seen =   new Set();
		while (target) {
			const asked = target;
			const page = await patiently(() => read(asked, signal), signal);
			if ("listId" in asked) title = (channel ? page.owner : page.title) ?? title;
			for (const video of page.videos) {
				if (seen.has(video.id)) continue;
				seen.add(video.id);
				raw.push({
					...video,
					channel: video.channel ?? (channel ? title : void 0)
				});
			}
			yield {
				title,
				videos: estimateDates(raw, channel)
			};
			target = page.continuation ? { continuation: page.continuation } : void 0;
		}
	}

	var sleep = (ms, signal) => new Promise((resolve) => {
		if (signal.aborted) return resolve();
		const stop = () => {
			clearTimeout(timer);
			resolve();
		};
		const timer = setTimeout(() => {
			signal.removeEventListener("abort", stop);
			resolve();
		}, ms);
		signal.addEventListener("abort", stop, { once: true });
	});

	var GIVE_UP = 8;

	var Pool = class {
		o;
		queue = [];
		halt = new AbortController();
		signal;
		most;
		allowed;
		active = 0;
		streak = 0;
		failures = 0;
		sinceFailure = 1e400;
		idle = true;
		reason;
		constructor(o) {
			this.o = o;
			this.most = o.concurrency ?? 8;
			this.allowed = this.most;
			this.signal = AbortSignal.any([o.signal, this.halt.signal]);
			this.signal.addEventListener("abort", () => this.settle(), { once: true });
		}
		add(items) {
			for (const item of items) this.queue.push({
				item,
				attempt: 0
			});
			this.idle = false;
			this.pump();
			this.settle();
		}
		settle() {
			if (this.idle || this.active) return;
			const stopped = this.signal.aborted;
			if (!stopped && this.queue.length) return;
			this.idle = true;
			if (this.halt.signal.aborted) this.o.onIdle("blocked", this.reason);
			else this.o.onIdle(stopped ? "aborted" : "done");
		}
		pump() {
			while (!this.signal.aborted && this.active < this.allowed && this.queue.length) {
				this.active++;
				this.work(this.queue.shift()).finally(() => {
					this.active--;
					this.pump();
					this.settle();
				});
			}
		}
		async work({ item, attempt }) {
			const { signal, o } = this;
			let result;
			try {
				result = await o.run(item, signal);
			} catch (error) {
				if (!signal.aborted) await this.failed(item, attempt, error);
				return;
			}
			if (signal.aborted) return;
			this.failures = 0;
			this.sinceFailure++;
			if (++this.streak >= 20 && this.allowed < this.most) {
				this.allowed++;
				this.streak = 0;
			}
			o.onDone(item, result);
		}
		async failed(item, attempt, error) {
			const { signal, o } = this;
			const kind = kindOf(error);
			if (kind === "format" || kind === "missing") return o.onFailed(item, error);
			this.failures++;
			this.streak = 0;
			if (kind === "blocked" || this.sinceFailure < 10) this.allowed = Math.max(1, this.allowed >> 1);
			this.sinceFailure = 0;
			if (this.failures >= GIVE_UP) {
				this.reason = kind;
				this.halt.abort();
				return;
			}
			if (attempt + 1 >= (o.tries ?? 4)) return o.onFailed(item, error);
			await (o.wait ?? sleep)((kind === "blocked" ? 2e3 : 250) * 2 ** attempt, signal);
			if (!signal.aborted) this.queue.unshift({
				item,
				attempt: attempt + 1
			});
		}
	};
	var debut = (h) => Math.max(0, h.time - 5);

	function traites(hits) {
		const groupes =   new Map();
		for (const suite of Map.groupBy(hits, (h) => h.videoId).values()) {
			let groupe = [];
			let fin = -1e400;
			for (const h of suite.toSorted((a, b) => a.time - b.time || a.until - b.until)) {
				if (debut(h) > fin) groupe = [];
				groupe.push(h);
				groupes.set(h, groupe);
				fin = groupe.length > 1 ? Math.max(fin, h.until + 8) : h.until + 8;
			}
		}
		return [...new Set(hits.map((h) => groupes.get(h)))];
	}

	var ordonner = (hits, depuis) => [hits.slice(0, depuis), hits.slice(depuis)].flatMap((part) => traites(part).flat());

	function traite(hits, index) {
		let dernier = index;
		let fin = hits[index].until + 8;
		for (;;) {
			const h = hits[dernier + 1];
			if (!h || h.videoId !== hits[index].videoId || h.time < hits[dernier].time || debut(h) > fin) return {
				dernier,
				fin
			};
			fin = Math.max(fin, h.until + 8);
			dernier++;
		}
	}

	function entendu(hits, premier, dernier, temps) {
		let i = premier;
		while (i < dernier && hits[i + 1].time <= temps) i++;
		return i;
	}

	var YoutubeTab = class {
		onPage;
		onSegment;
		onTime;
		#page =   state({ kind: "other" });
		get page() {
			return get(this.#page);
		}
		set page(value) {
			set(this.#page, value);
		}
		#time =   state(0);
		get time() {
			return get(this.#time);
		}
		set time(value) {
			set(this.#time, value, true);
		}
		constructor(onPage, onSegment, onTime) {
			this.onPage = onPage;
			this.onSegment = onSegment;
			this.onTime = onTime;
		}
		start() {
			pilote.relier({
				page: (page) => {
					this.page = page;
					this.time = 0;
					this.onPage(page);
				},
				temps: (t) => {
					this.time = t;
					this.onTime(t);
				},
				extrait: (e) => this.onSegment(e)
			});
		}
		transcript(videoId, lang, signal) {
			return youtube("transcript", {
				videoId,
				lang
			}, signal);
		}
		async list(target, lang, signal) {
			const [cle, rang] = ("listId" in target ? target.listId : target.continuation).split("#");
			const ensemble = pilote.ensembles.get(cle);
			return ensemble ? ensemble(Number(rang) || 0, signal) : youtube("list", {
				target,
				lang
			}, signal);
		}
		tell = (method, params) => pilote.commander(method, params);
		navigate(videoId, time, listId) {
			pilote.ouvrir(videoId, Math.floor(time), listId);
		}
	};

	var STEP = 500;
	var Panel = class {
		#settings =   state(proxy(loadSettings()));
		get settings() {
			return get(this.#settings);
		}
		set settings(value) {
			set(this.#settings, value, true);
		}
		tab = new YoutubeTab((page) => this.arrive(page), (event) => this.advanceReel(event), (time) => this.followReel(time));
		#source =   state();
		get source() {
			return get(this.#source);
		}
		set source(value) {
			set(this.#source, value);
		}
		#videos =   state([]);
		get videos() {
			return get(this.#videos);
		}
		set videos(value) {
			set(this.#videos, value);
		}
		#listing =   state(false);
		get listing() {
			return get(this.#listing);
		}
		set listing(value) {
			set(this.#listing, value, true);
		}
		#failure =   state();
		get failure() {
			return get(this.#failure);
		}
		set failure(value) {
			set(this.#failure, value, true);
		}
		#read =   state(0);
		get read() {
			return get(this.#read);
		}
		set read(value) {
			set(this.#read, value, true);
		}
		#empty =   state(0);
		get empty() {
			return get(this.#empty);
		}
		set empty(value) {
			set(this.#empty, value, true);
		}
		#failed =   state(0);
		get failed() {
			return get(this.#failed);
		}
		set failed(value) {
			set(this.#failed, value, true);
		}
		#queued =   state(0);
		get queued() {
			return get(this.#queued);
		}
		set queued(value) {
			set(this.#queued, value, true);
		}
		#remaining =   state(0);
		get remaining() {
			return get(this.#remaining);
		}
		set remaining(value) {
			set(this.#remaining, value, true);
		}
		#paused =   state(false);
		get paused() {
			return get(this.#paused);
		}
		set paused(value) {
			set(this.#paused, value, true);
		}
		#armed =   state(false);
		get armed() {
			return get(this.#armed);
		}
		set armed(value) {
			set(this.#armed, value, true);
		}
		#text =   state("");
		get text() {
			return get(this.#text);
		}
		set text(value) {
			set(this.#text, value, true);
		}
		#meaning =   state(false);
		get meaning() {
			return get(this.#meaning);
		}
		set meaning(value) {
			set(this.#meaning, value, true);
		}
		#results =   state(  new Map());
		get results() {
			return get(this.#results);
		}
		set results(value) {
			set(this.#results, value);
		}
		#variants =   state([]);
		get variants() {
			return get(this.#variants);
		}
		set variants(value) {
			set(this.#variants, value);
		}
		#refused =   state([]);
		get refused() {
			return get(this.#refused);
		}
		set refused(value) {
			set(this.#refused, value);
		}
		#searching =   state(false);
		get searching() {
			return get(this.#searching);
		}
		set searching(value) {
			set(this.#searching, value, true);
		}
		#suggestions =   state([]);
		get suggestions() {
			return get(this.#suggestions);
		}
		set suggestions(value) {
			set(this.#suggestions, value);
		}
		#selected =   state(-1);
		get selected() {
			return get(this.#selected);
		}
		set selected(value) {
			set(this.#selected, value, true);
		}
		#expressions =   state([]);
		get expressions() {
			return get(this.#expressions);
		}
		set expressions(value) {
			set(this.#expressions, value);
		}
		#relatedWords =   state([]);
		get relatedWords() {
			return get(this.#relatedWords);
		}
		set relatedWords(value) {
			set(this.#relatedWords, value);
		}
		#meaningState =   state("idle");
		get meaningState() {
			return get(this.#meaningState);
		}
		set meaningState(value) {
			set(this.#meaningState, value, true);
		}
		#translations =   state({});
		get translations() {
			return get(this.#translations);
		}
		set translations(value) {
			set(this.#translations, value);
		}
		#translationState =   state();
		get translationState() {
			return get(this.#translationState);
		}
		set translationState(value) {
			set(this.#translationState, value, true);
		}
		#download =   state();
		get download() {
			return get(this.#download);
		}
		set download(value) {
			set(this.#download, value, true);
		}
		#reel =   state();
		get reel() {
			return get(this.#reel);
		}
		set reel(value) {
			set(this.#reel, value);
		}
		index = new SearchSession((p) => this.receive(p));
		states =   new Map();
		limit = STEP;
		unlisted = false;
		work = new AbortController();
		pool;
		run = 0;
		thinking = new AbortController();
		arrivingAt;
		languages = [];
		#query =   user_derived(() => parseQuery(this.text));
		get query() {
			return get(this.#query);
		}
		set query(value) {
			set(this.#query, value);
		}
		#blank =   user_derived(() => isEmpty(this.query));
		get blank() {
			return get(this.#blank);
		}
		set blank(value) {
			set(this.#blank, value);
		}
		#keyTerms =   user_derived(() => {
			const terms = this.query.groups.flat();
			const strong = terms.filter((term) => term.kind === "exact" || !isStopword(normalize(term.text)));
			return strong.length ? strong : terms;
		});
		get keyTerms() {
			return get(this.#keyTerms);
		}
		set keyTerms(value) {
			set(this.#keyTerms, value);
		}
		#asked =   user_derived(() => this.meaning && !this.blank ? {
			groups: [[
				{
					text: this.text.trim(),
					kind: "exact",
					open: true
				},
				...this.keyTerms,
				...this.expressions.map((text) => ({
					text,
					kind: text.includes(" ") ? "exact" : "word"
				}))
			]],
			excluded: this.query.excluded
		} : this.query);
		get asked() {
			return get(this.#asked);
		}
		set asked(value) {
			set(this.#asked, value);
		}
		#groups =   user_derived(() => {
			const out = [];
			for (const video of this.videos) {
				const result = this.results.get(video.id);
				if (result) out.push({
					video,
					result
				});
			}
			if (this.meaning) {
				out.sort((a, b) => b.result.score - a.result.score || b.result.mentions - a.result.mentions);
				return out.map((g) => ({
					...g,
					result: {
						...g.result,
						hits: g.result.hits.toSorted((a, b) => b.score - a.score || a.time - b.time)
					}
				}));
			}
			return out;
		});
		get groups() {
			return get(this.#groups);
		}
		set groups(value) {
			set(this.#groups, value);
		}
		#hits =   user_derived(() => this.groups.flatMap((g) => g.result.hits));
		get hits() {
			return get(this.#hits);
		}
		set hits(value) {
			set(this.#hits, value);
		}
		#passages =   user_derived(() => this.groups.reduce((n, g) => n + g.result.passages, 0));
		get passages() {
			return get(this.#passages);
		}
		set passages(value) {
			set(this.#passages, value);
		}
		#byId =   user_derived(() => new Map(this.videos.map((v) => [v.id, v])));
		get byId() {
			return get(this.#byId);
		}
		set byId(value) {
			set(this.#byId, value);
		}
		#playing =   user_derived(() => {
			const { page, time } = this.tab;
			if (page.kind !== "watch") return void 0;
			return (this.results.get(page.video.id)?.hits ?? []).findLast((h) => time >= h.time - 1 && time <= h.until + 4);
		});
		get playing() {
			return get(this.#playing);
		}
		set playing(value) {
			set(this.#playing, value);
		}
		#scopes =   user_derived(() => {
			const { page } = this.tab;
			const current = this.source?.scope;
			const out = [];
			if (page.kind === "watch") out.push("video");
			if (page.kind === "playlist" || page.kind === "watch" && page.listId || current === "playlist") out.push("playlist");
			if (page.kind === "channel" || page.kind === "watch" && page.video.channelId || current === "channel") out.push("channel");
			return out;
		});
		get scopes() {
			return get(this.#scopes);
		}
		set scopes(value) {
			set(this.#scopes, value);
		}
		constructor() {
			onSettings((s) => Object.assign(this.settings, s));
			queueMicrotask(() => this.tab.start());
			user_effect(() => {
				const request = {
					query: this.asked,
					options: {
						whole: this.settings.whole,
						near: this.settings.near || 1e400,
						dense: this.meaning
					},
					fuzzy: this.settings.fuzzy && !this.meaning,
					refused: this.refused,
					translations: this.settings.translate ? this.translations : {}
				};
				if (!this.source || isEmpty(request.query)) {
					this.run++;
					this.results =   new Map();
					this.variants = [];
					this.searching = false;
					return;
				}
				this.searching = true;
				this.index.search({
					run: ++this.run,
					...request
				});
			});
			user_effect(() => {
				const { page } = this.tab;
				if (page.kind !== "watch") return;
				this.tab.tell("marks", { times: this.results.get(page.video.id)?.hits.map((h) => h.time) ?? [] });
			});
		}
		set(key, value) {
			this.settings[key] = value;
			saveSettings(this.settings);
		}
		sourceFor(scope, page) {
			if (page.kind === "watch") {
				const { video, listId } = page;
				if (scope === "video") return {
					scope,
					key: video.id,
					title: video.title
				};
				if (scope === "playlist" && listId) return {
					scope,
					key: listId,
					title: t("scopePlaylist")
				};
				if (scope === "channel" && video.channelId) return {
					scope,
					key: video.channelId,
					title: video.channel ?? t("scopeChannel")
				};
			}
			if (page.kind === "playlist" && scope === "playlist") return {
				scope,
				key: page.listId,
				title: page.title
			};
			if (page.kind === "channel" && scope === "channel") return {
				scope,
				key: page.id,
				title: page.title
			};
		}
		arrive(page) {
			if (page.kind === "watch" && this.arrivingAt === page.video.id) {
				this.arrivingAt = void 0;
				this.playReel();
			}
			const scope = this.source?.scope;
			if (this.staysWith(page)) return;
			const next = page.kind === "watch" ? "video" : page.kind === "other" ? void 0 : page.kind;
			const source = next && this.sourceFor(next, page);
			if (!source) {
				if (scope) this.close();
				return;
			}
			if (source.key !== this.source?.key) this.open(source, next === "video");
		}

		staysWith(page) {
			const { source } = this;
			if (source?.scope !== "playlist" && source?.scope !== "channel") return false;
			if (page.kind === "watch") return this.opened.has(page.video.id) || source.scope === "playlist" && page.listId === source.key;
			return this.sourceFor(source.scope, page)?.key === source.key;
		}

		opened =   new Set();

		choose(scope) {
			const source = this.sourceFor(scope, this.tab.page);
			if (source && source.key !== this.source?.key) this.open(source, !this.blank);
		}
		close() {
			this.work.abort();
			this.work = new AbortController();
			this.pool = void 0;
			this.states.clear();
			this.limit = STEP;
			this.source = void 0;
			this.videos = [];
			this.results =   new Map();
			this.suggestions = [];
			this.relatedWords = [];
			this.languages = [];
			this.failure = void 0;
			this.listing = this.unlisted = this.paused = this.armed = false;
			this.selected = -1;
			this.opened.clear();
			this.count();
			this.index.reset();
		}
		open(source, armed) {
			this.close();
			this.source = source;
			if (this.tab.page.kind === "watch") this.opened.add(this.tab.page.video.id);
			this.armed = armed || source.scope === "video";
			if (source.scope === "video") {
				const { page } = this.tab;
				if (page.kind === "watch") this.videos = [page.video];
				this.schedule();
			} else this.list(source);
		}
		async list(source) {
			const { signal } = this.work;
			this.listing = this.unlisted = true;
			try {
				for await (const step of listVideos(source.scope === "channel", source, (target, s) => this.tab.list(target, uiLang, s), signal)) {
					if (signal.aborted) return;
					this.source = {
						...source,
						title: step.title
					};
					this.videos = step.videos;
					this.schedule();
				}
				this.unlisted = false;
			} catch (e) {
				if (signal.aborted) return;
				this.failure = kindOf(e);
			}
			if (!signal.aborted) {
				this.listing = false;
				this.schedule();
			}
		}
		count() {
			const n = {
				queued: 0,
				read: 0,
				empty: 0,
				failed: 0
			};
			for (const state of this.states.values()) n[state]++;
			Object.assign(this, n);
			this.remaining = this.videos.reduce((sum, v) => sum + (this.states.has(v.id) ? 0 : 1), 0);
		}
		async schedule() {
			if (!this.armed || this.paused) return this.count();
			const { signal } = this.work;
			const next = [];
			for (const video of this.videos) {
				if (this.states.size >= this.limit) break;
				if (this.states.has(video.id)) continue;
				this.states.set(video.id, "queued");
				next.push(video);
			}
			this.count();
			if (!next.length) return;
			const lang = captionLanguage();
			for (let i = 0; i < next.length; i += 100) {
				const part = next.slice(i, i + 100);
				const known = await this.index.open(part, lang);
				if (signal.aborted) return;
				const missing = part.filter((v) => {
					const lines = known[v.id];
					if (lines === void 0) return true;
					this.states.set(v.id, lines ? "read" : "empty");
					return false;
				});
				this.count();
				if (missing.length) this.reader().add(missing);
				else if (!this.queued) this.learn();
			}
		}
		reader() {
			if (this.pool) return this.pool;
			const { signal } = this.work;
			const lang = captionLanguage();
			let refresh = 0;
			const soon = () => {
				refresh ||= window.setTimeout(() => {
					refresh = 0;
					if (!signal.aborted) this.count();
				}, 80);
			};
			this.pool = new Pool({
				signal,
				run: (video, s) => this.tab.transcript(video.id, lang, s),
				onDone: (video, transcript) => {
					this.states.set(video.id, transcript.texts.length ? "read" : "empty");
					if (this.failure === "format") this.failure = void 0;
					this.index.add(video, transcript);
					soon();
				},
				onFailed: (video, error) => {
					this.states.set(video.id, "failed");
					if (this.source?.scope === "video" || kindOf(error) === "format" && ![...this.states.values()].includes("read")) this.failure = kindOf(error);
					soon();
				},
				onIdle: (end, reason) => {
					if (end === "aborted") return;
					this.pool = void 0;
					if (end === "blocked") {
						this.failure = reason === "offline" ? "offline" : "blocked";
						this.paused = true;
						this.forget("queued");
					}
					this.count();
					this.learn();
				}
			});
			return this.pool;
		}
		forget(which) {
			for (const [id, state] of this.states) if (state === which) this.states.delete(id);
		}

		async learn() {
			const { signal } = this.work;
			const suggestions = await this.index.suggest();
			if (signal.aborted) return;
			this.suggestions = suggestions;
			this.languages = this.index.languages();
			if (this.settings.translate) this.translate(false);
			if (this.meaning) this.think(false);
		}
		start() {
			this.armed = true;
			this.schedule();
		}
		pause() {
			this.paused = true;
			this.pool = void 0;
			this.work.abort();
			this.work = new AbortController();
			this.listing = false;
			this.forget("queued");
			this.count();
		}
		resume() {
			this.paused = false;
			this.armed = true;
			this.failure = void 0;
			this.forget("failed");
			if (this.unlisted && this.source) this.list(this.source);
			else if (!this.videos.length && this.source) this.open(this.source, true);
			else this.schedule();
		}
		readMore() {
			this.limit = this.states.size + STEP;
			this.paused = false;
			this.schedule();
		}

		async reread() {
			const { source } = this;
			if (source?.scope !== "video") return;
			await this.index.drop(source.key, captionLanguage());
			this.open(source, true);
		}
		type(text) {
			this.text = text;
			this.selected = -1;
			this.refused = [];
			this.expressions = [];
			this.relatedWords = [];
			this.translations = {};
			this.reel = void 0;
			this.thinking.abort();
			this.thinking = new AbortController();
			if (this.meaningState !== "idle") this.meaningState = "idle";
			this.translationState = void 0;
			if (this.blank) return;
			if (!this.armed) this.start();
			clearTimeout(this.typing);
			this.typing = window.setTimeout(() => {
				if (this.settings.translate) this.translate(false);
				if (this.meaning) this.think(false);
			}, 500);
		}
		typing = 0;
		receive(progress) {
			if (progress.run !== this.run) return;
			if (progress.first || progress.results.length) {
				const results = progress.first ?   new Map() : new Map(this.results);
				for (const result of progress.results) results.set(result.videoId, result);
				this.results = results;
			}
			this.variants = progress.variants;
			this.searching = !progress.done;
		}
		refuse(word) {
			this.refused = [...this.refused, word];
		}
		setMeaning(on) {
			this.meaning = on;
			this.expressions = [];
			this.relatedWords = [];
			this.meaningState = "idle";
			if (on && !this.blank) this.think(false);
		}
		removeExpression(text) {
			this.expressions = this.expressions.filter((e) => e !== text);
		}
		addExpression(text) {
			if (!this.expressions.includes(text)) this.expressions = [...this.expressions, text];
			this.relatedWords = this.relatedWords.filter((w) => w !== text);
		}

		async think(asked) {
			const topic = this.text.trim();
			if (!topic || this.meaningState === "busy") return;
			const { signal } = this.thinking;
			const heard = this.languages[0] ?? captionLanguage();
			const own = ownLanguage();
			const readiness = await meaningReadiness(own, heard);
			if (signal.aborted) return;
			if (readiness === "none") {
				this.meaningState = "none";
				const words = await this.index.related(this.keyTerms.map((term) => term.text));
				if (!signal.aborted) this.relatedWords = words.map((w) => w.text);
				return;
			}
			if (readiness === "download" && !asked) {
				this.meaningState = "download";
				return;
			}
			this.meaningState = "busy";
			try {
				this.expressions = await expressionsFor(topic, own, heard, {
					signal,
					onDownload: (p) => this.download = p
				});
				this.meaningState = "ready";
			} catch {
				if (!signal.aborted) this.meaningState = "none";
			} finally {
				this.download = void 0;
			}
		}
		setTranslate(on) {
			this.set("translate", on);
			this.translations = {};
			this.translationState = void 0;
			if (on) this.translate(false);
		}
		async translate(asked) {
			if (this.blank) return;
			const { signal } = this.thinking;
			const own = ownLanguage();
			const terms = this.query.groups.flat();
			for (const lang of this.languages.filter((l) => l !== own).slice(0, 3)) {
				if (this.translations[lang]) continue;
				const readiness = await translatorReadiness(own, lang);
				if (signal.aborted) return;
				if (readiness === "none" || readiness === "download" && !asked) {
					this.translationState = {
						lang,
						state: readiness
					};
					continue;
				}
				this.translationState = {
					lang,
					state: "busy"
				};
				try {
					const translated = await translateAll(terms.map((term) => term.text), own, lang, {
						signal,
						onDownload: (p) => this.download = p
					});
					let next = 0;
					const groups = this.query.groups.map((group) => group.map(() => {
						const text = translated[next++];
						return {
							text,
							kind: /\s/.test(text) ? "exact" : "word"
						};
					}));
					this.translations = {
						...this.translations,
						[lang]: groups
					};
					this.translationState = {
						lang,
						state: "ready"
					};
				} catch {
					if (signal.aborted) return;
					this.translationState = {
						lang,
						state: "none"
					};
				} finally {
					this.download = void 0;
				}
			}
		}
		translatedText(lang) {
			return (this.translations[lang] ?? []).map((g) => g.map((term) => term.text).join(" | ")).join(" ");
		}
		go(hit) {
			this.selected = this.hits.indexOf(hit);
			this.reel = void 0;
			const { videoId, time: at } = hit;
			const time = Math.max(0, at - 3);
			const { page } = this.tab;
			const list = this.source?.scope === "playlist" ? this.source.key : void 0;
			this.opened.add(videoId);
			if (page.kind === "watch" && page.video.id === videoId) this.tab.tell("play", { time });
			else this.tab.navigate(videoId, time, list);
		}
		step(by) {
			if (!this.hits.length) return;
			this.selected = Math.min(this.hits.length - 1, Math.max(0, this.selected + by));
		}
		enter() {
			const hit = this.hits[Math.max(0, this.selected)];
			if (hit) this.go(hit);
		}
		startReel() {
			if (!this.hits.length) return;
			const index = Math.max(0, this.selected);
			this.reel = {
				hits: ordonner(this.hits, index),
				index
			};
			this.playReel();
		}
		playReel(skip = false) {
			const { reel } = this;
			const hit = reel?.hits[reel.index];
			if (!hit) return;
			this.selected = this.hits.indexOf(hit);
			const lead = Math.max(0, hit.time - 5);
			const start = skip && this.tab.time > lead ? hit.time : lead;
			const { dernier: last, fin: end } = traite(reel.hits, reel.index);
			this.reel = {
				...reel,
				from: reel.index,
				last,
				end
			};
			const { page } = this.tab;
			if (page.kind === "watch" && page.video.id === hit.videoId) this.tab.tell("segment", {
				start,
				end
			});
			else {
				this.arrivingAt = hit.videoId;
				this.opened.add(hit.videoId);
				this.tab.navigate(hit.videoId, start);
			}
		}
		moveReel(by) {
			const { reel } = this;
			if (!reel) return;
			const index = reel.index + by;
			if (index < 0 || index >= reel.hits.length) return this.stopReel();
			this.reel = {
				...reel,
				index
			};
			this.playReel(by > 0 && index <= (reel.last ?? -1));
		}

		followReel(time) {
			const { reel, tab: { page } } = this;
			if (reel?.last === void 0 || page.kind !== "watch" || page.video.id !== reel.hits[reel.index].videoId || time > reel.end + 1) return;
			const index = entendu(reel.hits, reel.from, reel.last, time);
			if (index === reel.index) return;
			this.reel = {
				...reel,
				index
			};
			this.selected = this.hits.indexOf(reel.hits[index]);
		}
		advanceReel(event) {
			const { reel } = this;
			if (event !== "segment-end" || !reel) return void (this.reel = void 0);
			this.reel = {
				...reel,
				index: reel.last ?? reel.index
			};
			this.moveReel(1);
		}
		stopReel() {
			this.reel = void 0;
			this.arrivingAt = void 0;
			this.tab.tell("stop", void 0);
		}

		copy = (hit) => copier(momentText(hit, this.byId.get(hit.videoId), 3));
	};

	var root$1 =   from_tree([[
		"button",
		{ type: "button" },
		" "
	]]);
	var root_1$1 =   from_tree([["div", {
		class: "ta-rep-onglets",
		role: "group"
	}]]);
	var root_2$1 =   from_tree([[
		"p",
		{ class: "ta-rep-ou" },
		" "
	]]);
	var root_3$1 =   from_tree([[
		"p",
		{ class: "ta-rep-doux" },
		" "
	]]);
	var root_4$1 =   from_tree([[
		"button",
		{ type: "button" },
		,
	]]);
	var root_5$1 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-puce"
		},
		" "
	]]);
	var root_6$1 =   from_tree([[
		"option",
		null,
		" "
	]]);
	var root_7$1 =   from_tree([[
		"label",
		{ class: "ta-rep-ecart" },
		" ",
		["select"]
	]]);
	var root_8$1 =   from_tree([[
		"p",
		{
			class: "ta-rep-doux",
			role: "status"
		},
		" "
	]]);
	var root_9$1 =   from_tree([[
		"p",
		{ class: "ta-rep-doux" },
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-lien"
			},
			" "
		]
	]]);
	var root_10$1 =   from_tree([[
		"p",
		{ class: "ta-rep-doux" },
		" "
	]]);
	var root_11 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-puce"
		},
		" ",
		,
	]]);
	var root_12 =   from_tree([[
		"div",
		{ class: "ta-puces" },
		[
			"span",
			null,
			" "
		],
		,
	]]);
	var root_13 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-puce"
		},
		" "
	]]);
	var root_14 =   from_tree([[
		"div",
		{ class: "ta-puces" },
		[
			"span",
			null,
			" "
		],
		,
	]]);
	var root_15 =   from_tree([
		,
		,
		" ",
		,
		" ",
		,
	], 1);
	var root_16 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-puce"
		},
		" ",
		,
	]]);
	var root_17 =   from_tree([[
		"div",
		{ class: "ta-puces" },
		[
			"span",
			null,
			" "
		],
		,
	]]);
	var root_18 =   from_tree([" ", [
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]], 1);
	var root_19 =   from_tree([" ", [
		"strong",
		null,
		" "
	]], 1);
	var root_20 =   from_tree([[
		"p",
		{
			class: "ta-rep-doux",
			role: "status"
		},
		,
	]]);
	var root_21 =   from_tree([[
		"span",
		null,
		" "
	]]);
	var root_22 =   from_tree([[
		"strong",
		null,
		" "
	], ,], 1);
	var root_23 =   from_tree([[
		"span",
		null,
		" "
	]]);
	var root_24 =   from_tree([[
		"div",
		null,
		[
			"strong",
			null,
			" "
		],
		[
			"p",
			null,
			" ",
			[
				"button",
				{
					type: "button",
					class: "ta-lien"
				},
				" "
			]
		]
	]]);
	var root_25 =   from_tree([[
		"div",
		null,
		[
			"strong",
			null,
			" "
		],
		[
			"p",
			null,
			" "
		]
	]]);
	var root_26 =   from_tree([[
		"div",
		{
			class: "ta-rep-compte",
			role: "status"
		},
		,
	]]);
	var root_27 =   from_tree([
		["progress"],
		" ",
		[
			"span",
			null,
			" "
		],
		[
			"button",
			{
				type: "button",
				class: "ta-lien"
			},
			" "
		]
	], 1);
	var root_28 =   from_tree([[
		"span",
		null,
		" "
	], [
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]], 1);
	var root_29 =   from_tree([[
		"span",
		null,
		" "
	]]);
	var root_30 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]]);
	var root_31 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]]);
	var root_32 =   from_tree([
		[
			"span",
			null,
			" "
		],
		" ",
		,
		" ",
		,
	], 1);
	var root_33 =   from_tree([[
		"div",
		{ class: "ta-rep-lecture" },
		,
	]]);
	var root_34 =   from_tree([[
		"div",
		{ class: "ta-rep-lecture" },
		[
			"span",
			null,
			" "
		],
		[
			"button",
			{
				type: "button",
				class: "ta-lien"
			},
			" "
		]
	]]);
	var root_35 =   from_tree([[
		"div",
		{ class: "ta-rep-lecture" },
		[
			"span",
			null,
			" "
		],
		[
			"button",
			{
				type: "button",
				class: "ta-lien"
			},
			" "
		]
	]]);
	var root_36 =   from_tree([
		,
		,
		" ",
		,
	], 1);
	var root_37 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-lien"
		},
		" "
	]]);
	var root_38 =   from_tree([[
		"p",
		{
			class: "ta-note",
			role: "alert"
		},
		,
		[
			"span",
			null,
			" ",
			,
		]
	]]);
	var root_39 =   from_tree([[
		"p",
		{ class: "ta-rep-vide" },
		" ",
		[
			"small",
			null,
			" "
		],
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			" "
		]
	]]);
	var root_40 =   from_tree([[
		"p",
		{ class: "ta-rep-vide" },
		" "
	]]);
	var root_41 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-puce"
		},
		" ",
		[
			"small",
			null,
			" "
		]
	]]);
	var root_42 =   from_tree([
		[
			"h3",
			null,
			" "
		],
		" ",
		["div", { class: "ta-puces ta-puces--mots" }]
	], 1);
	var root_43 =   from_tree([[
		"p",
		{ class: "ta-rep-vide" },
		" "
	]]);
	var root_44 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-rep-video"
		},
		["img", {
			alt: "",
			width: "80",
			height: "45",
			loading: "lazy"
		}],
		[
			"span",
			null,
			[
				"b",
				null,
				" "
			],
			[
				"small",
				null,
				" "
			]
		]
	]]);
	var root_45 =   from_tree([[
		"mark",
		null,
		" "
	]]);
	var root_46 =   from_tree([[
		"li",
		null,
		[
			"button",
			{
				type: "button",
				class: "ta-passage"
			},
			[
				"time",
				null,
				" "
			],
			["span"]
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-passage-copier"
			},
			,
		]
	]]);
	var root_47 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-lien ta-rep-plus"
		},
		" "
	]]);
	var root_48 =   from_tree([[
		"section",
		null,
		,
		" ",
		["ol"],
		" ",
		,
	]]);
	var root_49 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton ta-rep-plus"
		},
		" "
	]]);
	var root_50 =   from_tree([
		[
			"button",
			{
				type: "button",
				class: "ta-bouton"
			},
			,
			" "
		],
		" ",
		[
			"span",
			null,
			" "
		]
	], 1);
	var root_51 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton ta-bouton--fort"
		},
		,
		" "
	]]);
	var root_52 =   from_tree([[
		"footer",
		null,
		,
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-rond ta-rond--plein"
			},
			,
		],
		" ",
		[
			"button",
			{
				type: "button",
				class: "ta-rond ta-rond--plein"
			},
			,
		]
	]]);
	var root_53 =   from_tree([[
		"aside",
		null,
		[
			"header",
			null,
			[
				"button",
				{
					type: "button",
					class: "ta-rond"
				},
				,
			],
			" ",
			[
				"h2",
				null,
				"Repère"
			]
		],
		" ",
		[
			"div",
			{ class: "ta-rep-haut" },
			[
				"p",
				{ class: "ta-rep-dit" },
				" "
			],
			" ",
			,
			" ",
			,
			" ",
			[
				"div",
				{ class: "ta-champ" },
				,
				" ",
				["input", {
					type: "search",
					autocomplete: "off",
					spellcheck: "false"
				}],
				" ",
				,
			],
			" ",
			["div", { class: "ta-puces" }],
			" ",
			,
			" ",
			,
			" ",
			,
			" ",
			,
		],
		" ",
		,
		" ",
		,
		" ",
		,
		" ",
		,
		" ",
		[
			"div",
			{ class: "ta-rep-liste" },
			,
			" ",
			,
			" ",
			,
		],
		" ",
		,
	]]);
	function Repere($$anchor, $$props) {
		push($$props, true);
		const panel = new Panel();
		let champ;
		let corps;
		user_effect(() => {
			const d = colonne.demande;
			if (d) untrack(() => {
				panel.type(d.texte);
				champ.focus();
			});
		});
		user_effect(() => {
			if (panel.source && !panel.armed && !panel.blank && !panel.paused) untrack(() => panel.start());
		});
		const NOMS = {
			video: "scopeVideo",
			playlist: "scopePlaylist",
			channel: "scopeChannel"
		};

		const groupes =   user_derived(() => [...new Map(panel.groups.map((g) => [g.video.id, g])).values()]);
		const portee =   user_derived(() => panel.source?.scope);
		const seule =   user_derived(() => get(portee) === "video");
		const avecIA = "LanguageModel" in globalThis;
		const avecTraduction = "Translator" in globalThis;
		const reglages =   user_derived(() => [
			...avecIA ? [{
				nom: t("optMeaning"),
				aide: t("optMeaningHelp"),
				oui: panel.meaning,
				poser: (v) => panel.setMeaning(v)
			}] : [],
			{
				nom: t("optFuzzy"),
				aide: t("optFuzzyHelp"),
				oui: panel.settings.fuzzy,
				poser: (v) => panel.set("fuzzy", v),
				non: panel.meaning
			},
			{
				nom: t("optWhole"),
				aide: t("optWholeHelp"),
				oui: panel.settings.whole,
				poser: (v) => panel.set("whole", v)
			},
			...avecTraduction ? [{
				nom: t("optTranslate"),
				aide: t("optTranslateHelp"),
				oui: panel.settings.translate,
				poser: (v) => panel.setTranslate(v)
			}] : []
		]);
		const total =   user_derived(() => panel.queued + panel.read + panel.empty + panel.failed);
		const occupe =   user_derived(() => panel.queued > 0 || panel.listing || panel.searching);
		const PANNE = {
			offline: "errorOffline",
			blocked: "errorBlocked",
			missing: "errorMissing",
			format: "errorFormat",
			retry: "errorRetry"
		};

		const groupee =   user_derived(() => panel.source?.key.startsWith("ens:") ? colonne.fouille : void 0);
		const enVideos =   user_derived(() => !!get(groupee)?.videos);

		const rien =   user_derived(() => !!panel.source && !get(seule) && !panel.listing && !panel.paused && !panel.failure && !panel.videos.length);
		const refaire = () => get(groupee) ? fouillerPlusieurs(get(groupee), panel.text) : panel.resume();
		const muette =   user_derived(() => get(seule) && panel.empty > 0);
		const traduit =   user_derived(() => panel.translationState);
		const premiers =   user_derived(() => get(seule) ? 100 : 4);
		let ouvertes =   state(proxy({}));
		let vues =   state(30);
		user_effect(() => {
			panel.text;
			panel.source;
			set(ouvertes, {}, true);
			set(vues, 30);
		});
		user_effect(() => {
			const hit = panel.hits[panel.selected];
			if (!hit) return;
			const g = get(groupes).findIndex((x) => x.video.id === hit.videoId);
			const n = get(groupes)[g].result.hits.indexOf(hit);
			if (g >= get(vues)) set(vues, g + 10);
			if (n >= (get(ouvertes)[hit.videoId] ?? get(premiers))) get(ouvertes)[hit.videoId] = n + 20;
		});
		user_effect(() => {
			panel.selected;
			requestAnimationFrame(() => corps?.querySelector(".ta-choisi")?.scrollIntoView({ block: "nearest" }));
		});
		function touche(e) {
			if (e.isComposing) return;
			if (e.key === "ArrowDown") panel.step(1);
			else if (e.key === "ArrowUp") panel.step(-1);
			else if (e.key === "Enter") panel.enter();
			else if (e.key === "Escape" && panel.text) panel.type("");
			else return;
			e.preventDefault();
			e.stopPropagation();
		}

		function aller(hit, e) {
			if (e.ctrlKey || e.metaKey) {
				const o = colonne.origines.get(hit.videoId);
				open(adresse({
					vue: "lecture",
					login: o?.login ?? colonne.login,
					liste: o?.liste,
					video: hit.videoId,
					t: Math.max(0, Math.floor(hit.time - 3))
				}), "_blank", "noopener");
			} else panel.go(hit);
		}
		let copie =   state(void 0);
		async function copier(hit) {
			if (!await panel.copy(hit)) return;
			set(copie, hit);
			setTimeout(() => get(copie) === hit && set(copie, void 0), 1500);
		}
		const quand = (v) => v.publishedAt ? `${ilYA(v.publishedAt)} · ` : "";
		const pas = (n) => {
			panel.step(n);
			panel.enter();
		};
		var aside = root_53();
		var header = child(aside);
		var button = child(header);
		var node = child(button);
		{
			let $0 =   user_derived(() => $$props.lecture ? "replier" : "croix");
			Icone(node, { get nom() {
				return get($0);
			} });
		}
		reset(button);
		next$12(2);
		reset(header);
		var div = sibling(header, 2);
		var p_1 = child(div);
		var text$1 = only_child(p_1, true);
		var node_1 = sibling(p_1, 2);
		var consequent = ($$anchor) => {
			var div_1 = root_1$1();
			each(div_1, 20, () => panel.scopes, (s) => s, ($$anchor, s) => {
				var button_1 = root$1();
				var text_1 = only_child(button_1, true);
				template_effect(($0) => {
					set_attribute(button_1, "aria-pressed", get(portee) === s);
					set_text(text_1, $0);
				}, [() => t(NOMS[s])]);
				delegated("click", button_1, () => {
					colonne.origines.clear();
					panel.choose(s);
				});
				append($$anchor, button_1);
			});
			reset(div_1);
			template_effect(($0) => set_attribute(div_1, "aria-label", $0), [() => t("scopes")]);
			append($$anchor, div_1);
		};
		var consequent_1 = ($$anchor) => {
			const ou =   user_derived(() => get(groupee)?.titre ?? panel.source.title);
			var p_2 = root_2$1();
			var text_2 = only_child(p_2, true);
			template_effect(() => {
				set_attribute(p_2, "title", get(ou));
				set_text(text_2, get(ou));
			});
			append($$anchor, p_2);
		};
		if_block(node_1, ($$render) => {
			if (panel.scopes.length > 1 && ($$props.lecture || !get(groupee))) $$render(consequent);
			else if (panel.source && !get(seule)) $$render(consequent_1, 1);
		});
		var node_2 = sibling(node_1, 2);
		var consequent_2 = ($$anchor) => {
			var p_3 = root_3$1();
			var text_3 = only_child(p_3, true);
			template_effect(($0) => set_text(text_3, $0), [() => t(get(enVideos) ? "videosPage" : "playlistsPage", { n: colonne.prises.size })]);
			append($$anchor, p_3);
		};
		if_block(node_2, ($$render) => {
			if (get(groupee) && colonne.prises.size) $$render(consequent_2);
		});
		var div_2 = sibling(node_2, 2);
		var node_3 = child(div_2);
		Icone(node_3, { nom: "loupe" });
		var input = sibling(node_3, 2);
		remove_input_defaults(input);
		bind_this(input, ($$value) => champ = $$value, () => champ);
		var node_4 = sibling(input, 2);
		var consequent_3 = ($$anchor) => {
			var button_2 = root_4$1();
			Icone(child(button_2), { nom: "croix" });
			reset(button_2);
			template_effect(($0) => set_attribute(button_2, "aria-label", $0), [() => t("clear")]);
			delegated("click", button_2, () => {
				panel.type("");
				champ.focus();
			});
			append($$anchor, button_2);
		};
		if_block(node_4, ($$render) => {
			if (panel.text) $$render(consequent_3);
		});
		reset(div_2);
		var div_3 = sibling(div_2, 2);
		each(div_3, 21, () => get(reglages), (r) => r.nom, ($$anchor, r) => {
			var button_3 = root_5$1();
			var text_4 = only_child(button_3, true);
			template_effect(() => {
				set_attribute(button_3, "aria-pressed", get(r).oui);
				button_3.disabled = get(r).non;
				set_attribute(button_3, "title", get(r).aide);
				set_text(text_4, get(r).nom);
			});
			delegated("click", button_3, () => get(r).poser(!get(r).oui));
			append($$anchor, button_3);
		});
		reset(div_3);
		var node_6 = sibling(div_3, 2);
		var consequent_4 = ($$anchor) => {
			var label = root_7$1();
			var text_5 = child(label, true);
			var select = sibling(text_5);
			each(select, 20, () => [
				10,
				30,
				60,
				0
			], (s) => s, ($$anchor, s) => {
				var option = root_6$1();
				var text_6 = only_child(option, true);
				var option_value = {};
				template_effect(($0) => {
					set_text(text_6, $0);
					if (option_value !== (option_value = s)) option.value = (option.__value = option_value) ?? "";
				}, [() => s ? t("nearSeconds", { s }) : t("nearAll")]);
				append($$anchor, option);
			});
			reset(select);
			var select_value;
			init_select(select);
			reset(label);
			template_effect(($0) => {
				set_text(text_5, $0);
				if (select_value !== (select_value = panel.settings.near)) select.value = (select.__value = select_value) ?? "", select_option(select, select_value);
			}, [() => t("near")]);
			delegated("change", select, (e) => panel.set("near", Number(e.currentTarget.value)));
			append($$anchor, label);
		};
		if_block(node_6, ($$render) => {
			if (panel.query.groups.length > 1 && !panel.meaning) $$render(consequent_4);
		});
		var node_7 = sibling(node_6, 2);
		var consequent_10 = ($$anchor) => {
			var fragment = root_15();
			var node_8 = first_child(fragment);
			var consequent_5 = ($$anchor) => {
				var p_4 = root_8$1();
				var text_7 = only_child(p_4, true);
				template_effect(($0) => set_text(text_7, $0), [() => panel.download === void 0 ? t("meaningBusy") : t("downloading", { percent: Math.round(panel.download * 100) })]);
				append($$anchor, p_4);
			};
			var consequent_6 = ($$anchor) => {
				var p_5 = root_9$1();
				var text_8 = child(p_5);
				var button_4 = sibling(text_8);
				var text_9 = only_child(button_4, true);
				reset(p_5);
				template_effect(($0, $1) => {
					set_text(text_8, `${$0 ?? ""} `);
					set_text(text_9, $1);
				}, [() => t("meaningDownload"), () => t("download")]);
				delegated("click", button_4, () => panel.think(true));
				append($$anchor, p_5);
			};
			var consequent_7 = ($$anchor) => {
				var p_6 = root_10$1();
				var text_10 = only_child(p_6, true);
				template_effect(($0) => set_text(text_10, $0), [() => t("meaningNoAi")]);
				append($$anchor, p_6);
			};
			if_block(node_8, ($$render) => {
				if (panel.meaningState === "busy") $$render(consequent_5);
				else if (panel.meaningState === "download") $$render(consequent_6, 1);
				else if (panel.meaningState === "none") $$render(consequent_7, 2);
			});
			var node_9 = sibling(node_8, 2);
			var consequent_8 = ($$anchor) => {
				var div_4 = root_12();
				var span = child(div_4);
				var text_11 = only_child(span, true);
				each(sibling(span), 16, () => panel.expressions, (m) => m, ($$anchor, m) => {
					var button_5 = root_11();
					var text_12 = child(button_5, true);
					Icone(sibling(text_12), {
						nom: "croix",
						taille: 12
					});
					reset(button_5);
					template_effect(($0) => {
						set_attribute(button_5, "title", $0);
						set_text(text_12, m);
					}, [() => t("refuse", { word: m })]);
					delegated("click", button_5, () => panel.removeExpression(m));
					append($$anchor, button_5);
				});
				reset(div_4);
				template_effect(($0) => set_text(text_11, $0), [() => t("alsoSearching")]);
				append($$anchor, div_4);
			};
			if_block(node_9, ($$render) => {
				if (panel.expressions.length) $$render(consequent_8);
			});
			var node_12 = sibling(node_9, 2);
			var consequent_9 = ($$anchor) => {
				var div_5 = root_14();
				var span_1 = child(div_5);
				var text_13 = only_child(span_1, true);
				each(sibling(span_1), 16, () => panel.relatedWords, (m) => m, ($$anchor, m) => {
					var button_6 = root_13();
					var text_14 = only_child(button_6);
					template_effect(($0) => {
						set_attribute(button_6, "title", $0);
						set_text(text_14, `+ ${m ?? ""}`);
					}, [() => t("addWord", { word: m })]);
					delegated("click", button_6, () => panel.addExpression(m));
					append($$anchor, button_6);
				});
				reset(div_5);
				template_effect(($0) => set_text(text_13, $0), [() => t("relatedWords")]);
				append($$anchor, div_5);
			};
			if_block(node_12, ($$render) => {
				if (panel.relatedWords.length) $$render(consequent_9);
			});
			append($$anchor, fragment);
		};
		if_block(node_7, ($$render) => {
			if (panel.meaning && !panel.blank) $$render(consequent_10);
		});
		var node_14 = sibling(node_7, 2);
		var consequent_11 = ($$anchor) => {
			var div_6 = root_17();
			var span_2 = child(div_6);
			var text_15 = only_child(span_2, true);
			each(sibling(span_2), 17, () => panel.variants.filter((v) => !panel.refused.includes(v.text)), (v) => v.text, ($$anchor, v) => {
				var button_7 = root_16();
				var text_16 = child(button_7, true);
				Icone(sibling(text_16), {
					nom: "croix",
					taille: 12
				});
				reset(button_7);
				template_effect(($0) => {
					set_attribute(button_7, "title", $0);
					set_text(text_16, get(v).text);
				}, [() => t("refuse", { word: get(v).text })]);
				delegated("click", button_7, () => panel.refuse(get(v).text));
				append($$anchor, button_7);
			});
			reset(div_6);
			template_effect(($0) => set_text(text_15, $0), [() => t("heardAs")]);
			append($$anchor, div_6);
		};
		var d_1 =   user_derived(() => panel.variants.some((v) => !panel.refused.includes(v.text)));
		if_block(node_14, ($$render) => {
			if (get(d_1)) $$render(consequent_11);
		});
		var node_17 = sibling(node_14, 2);
		var consequent_16 = ($$anchor) => {
			var p_7 = root_20();
			var node_18 = child(p_7);
			var consequent_12 = ($$anchor) => {
				var text_17 = text();
				template_effect(($0) => set_text(text_17, $0), [() => t("downloading", { percent: Math.round(panel.download * 100) })]);
				append($$anchor, text_17);
			};
			var consequent_13 = ($$anchor) => {
				var fragment_2 = root_18();
				var text_18 = first_child(fragment_2);
				var button_8 = sibling(text_18);
				var text_19 = only_child(button_8, true);
				template_effect(($0, $1) => {
					set_text(text_18, `${$0 ?? ""} `);
					set_text(text_19, $1);
				}, [() => t("translateDownload", { lang: languageName(get(traduit).lang) }), () => t("download")]);
				delegated("click", button_8, () => panel.translate(true));
				append($$anchor, fragment_2);
			};
			var consequent_14 = ($$anchor) => {
				var text_20 = text();
				template_effect(($0) => set_text(text_20, $0), [() => t("translateNone", { lang: languageName(get(traduit).lang) })]);
				append($$anchor, text_20);
			};
			var consequent_15 = ($$anchor) => {
				var fragment_4 = root_19();
				var text_21 = first_child(fragment_4);
				var text_22 = only_child(sibling(text_21), true);
				template_effect(($0, $1, $2) => {
					set_text(text_21, `${$0 ?? ""}${$1 ?? ""}: `);
					set_text(text_22, $2);
				}, [
					() => t("translatedAs", { lang: languageName(get(traduit).lang) }),
					() => langue() === "fr" ? "\xA0" : "",
					() => panel.translatedText(get(traduit).lang)
				]);
				append($$anchor, fragment_4);
			};
			if_block(node_18, ($$render) => {
				if (get(traduit).state === "busy" && panel.download !== void 0) $$render(consequent_12);
				else if (get(traduit).state === "download") $$render(consequent_13, 1);
				else if (get(traduit).state === "none") $$render(consequent_14, 2);
				else if (get(traduit).state === "ready") $$render(consequent_15, 3);
			});
			reset(p_7);
			append($$anchor, p_7);
		};
		if_block(node_17, ($$render) => {
			if (panel.settings.translate && !panel.blank && get(traduit)) $$render(consequent_16);
		});
		reset(div);
		var node_19 = sibling(div, 2);
		var consequent_22 = ($$anchor) => {
			var div_7 = root_26();
			var node_20 = child(div_7);
			var consequent_18 = ($$anchor) => {
				var fragment_5 = root_22();
				var strong_1 = first_child(fragment_5);
				var text_23 = only_child(strong_1, true);
				var node_21 = sibling(strong_1);
				var consequent_17 = ($$anchor) => {
					var span_3 = root_21();
					var text_24 = only_child(span_3, true);
					template_effect(($0) => set_text(text_24, $0), [() => t("inVideos", { n: get(groupes).length })]);
					append($$anchor, span_3);
				};
				if_block(node_21, ($$render) => {
					if (!get(seule)) $$render(consequent_17);
				});
				template_effect(($0) => set_text(text_23, $0), [() => t("passages", { n: panel.passages })]);
				append($$anchor, fragment_5);
			};
			var consequent_19 = ($$anchor) => {
				var span_4 = root_23();
				var text_25 = only_child(span_4, true);
				template_effect(($0) => set_text(text_25, $0), [() => panel.read ? t("noResultYet") : t("searching")]);
				append($$anchor, span_4);
			};
			var consequent_20 = ($$anchor) => {
				var div_8 = root_24();
				var strong_2 = child(div_8);
				var text_26 = only_child(strong_2, true);
				var p_8 = sibling(strong_2);
				var text_27 = child(p_8);
				var button_9 = sibling(text_27);
				var text_28 = only_child(button_9, true);
				reset(p_8);
				reset(div_8);
				template_effect(($0, $1, $2) => {
					set_text(text_26, $0);
					set_text(text_27, `${$1 ?? ""} `);
					set_text(text_28, $2);
				}, [
					() => t("rienFouiller"),
					() => t("rienTexte"),
					() => t("retry")
				]);
				delegated("click", button_9, refaire);
				append($$anchor, div_8);
			};
			var consequent_21 = ($$anchor) => {
				var div_9 = root_25();
				var strong_3 = child(div_9);
				var text_29 = only_child(strong_3, true);
				var text_30 = only_child(sibling(strong_3), true);
				reset(div_9);
				template_effect(($0, $1) => {
					set_text(text_29, $0);
					set_text(text_30, $1);
				}, [() => t("noResult"), () => t("noResultTips")]);
				append($$anchor, div_9);
			};
			if_block(node_20, ($$render) => {
				if (panel.passages) $$render(consequent_18);
				else if (get(occupe)) $$render(consequent_19, 1);
				else if (get(rien)) $$render(consequent_20, 2);
				else if (panel.read) $$render(consequent_21, 3);
			});
			reset(div_7);
			template_effect(() => set_attribute(div_7, "aria-busy", get(occupe)));
			append($$anchor, div_7);
		};
		if_block(node_19, ($$render) => {
			if (!panel.blank) $$render(consequent_22);
		});
		var node_22 = sibling(node_19, 2);
		var consequent_29 = ($$anchor) => {
			var div_10 = root_33();
			var node_23 = child(div_10);
			var consequent_23 = ($$anchor) => {
				var fragment_6 = root_27();
				var progress = first_child(fragment_6);
				var span_5 = sibling(progress, 2);
				var text_31 = only_child(span_5, true);
				var button_10 = sibling(span_5);
				var text_32 = only_child(button_10, true);
				template_effect(($0, $1, $2) => {
					set_attribute(progress, "max", get(total));
					set_value(progress, get(total) - panel.queued);
					set_attribute(progress, "aria-label", $0);
					set_text(text_31, $1);
					set_text(text_32, $2);
				}, [
					() => t("readProgress", {
						done: get(total) - panel.queued,
						total: get(total)
					}),
					() => t("readProgress", {
						done: get(total) - panel.queued,
						total: get(total)
					}),
					() => t("pause")
				]);
				delegated("click", button_10, () => panel.pause());
				append($$anchor, fragment_6);
			};
			var consequent_24 = ($$anchor) => {
				var fragment_7 = root_28();
				var span_6 = first_child(fragment_7);
				var text_33 = only_child(span_6, true);
				var button_11 = sibling(span_6);
				var text_34 = only_child(button_11, true);
				template_effect(($0, $1) => {
					set_text(text_33, $0);
					set_text(text_34, $1);
				}, [() => t("readProgress", {
					done: panel.read + panel.empty,
					total: panel.read + panel.empty + panel.failed + panel.remaining
				}), () => t("resume")]);
				delegated("click", button_11, () => panel.resume());
				append($$anchor, fragment_7);
			};
			var consequent_25 = ($$anchor) => {
				var span_7 = root_29();
				var text_35 = only_child(span_7, true);
				template_effect(($0) => set_text(text_35, $0), [() => t("listing", { n: panel.videos.length })]);
				append($$anchor, span_7);
			};
			var consequent_28 = ($$anchor) => {
				var fragment_8 = root_32();
				var span_8 = first_child(fragment_8);
				var text_36 = only_child(span_8);
				var node_24 = sibling(span_8, 2);
				var consequent_26 = ($$anchor) => {
					var button_12 = root_30();
					var text_37 = only_child(button_12, true);
					template_effect(($0) => set_text(text_37, $0), [() => t("retry")]);
					delegated("click", button_12, () => panel.resume());
					append($$anchor, button_12);
				};
				if_block(node_24, ($$render) => {
					if (panel.failed) $$render(consequent_26);
				});
				var node_25 = sibling(node_24, 2);
				var consequent_27 = ($$anchor) => {
					var button_13 = root_31();
					var text_38 = only_child(button_13, true);
					template_effect(($0) => set_text(text_38, $0), [() => t("readMore", { n: Math.min(500, panel.remaining) })]);
					delegated("click", button_13, () => panel.readMore());
					append($$anchor, button_13);
				};
				if_block(node_25, ($$render) => {
					if (panel.armed && panel.remaining) $$render(consequent_27);
				});
				template_effect(($0, $1, $2) => set_text(text_36, `${$0 ?? ""}${$1 ?? ""}${$2 ?? ""}`), [
					() => t("readAll", { n: panel.read }),
					() => panel.empty ? `, ${t("withoutCaptions", { n: panel.empty })}` : "",
					() => panel.failed ? `, ${t("failedCount", { n: panel.failed })}` : ""
				]);
				append($$anchor, fragment_8);
			};
			if_block(node_23, ($$render) => {
				if (panel.queued) $$render(consequent_23);
				else if (panel.paused) $$render(consequent_24, 1);
				else if (panel.listing) $$render(consequent_25, 2);
				else if (get(total)) $$render(consequent_28, 3);
			});
			reset(div_10);
			append($$anchor, div_10);
		};
		if_block(node_22, ($$render) => {
			if (!get(seule) && panel.source) $$render(consequent_29);
		});
		var node_26 = sibling(node_22, 2);
		var consequent_32 = ($$anchor) => {
			var fragment_9 = root_36();
			var node_27 = first_child(fragment_9);
			var consequent_30 = ($$anchor) => {
				var div_11 = root_34();
				var span_9 = child(div_11);
				var text_39 = only_child(span_9, true);
				var button_14 = sibling(span_9);
				var text_40 = only_child(button_14, true);
				reset(div_11);
				template_effect(($0, $1) => {
					set_text(text_39, $0);
					set_text(text_40, $1);
				}, [() => t("listesCoupees", { n: colonne.ratees }), () => t("retry")]);
				delegated("click", button_14, refaire);
				append($$anchor, div_11);
			};
			if_block(node_27, ($$render) => {
				if (colonne.ratees) $$render(consequent_30);
			});
			var node_28 = sibling(node_27, 2);
			var consequent_31 = ($$anchor) => {
				var div_12 = root_35();
				var span_10 = child(div_12);
				var text_41 = only_child(span_10, true);
				var button_15 = sibling(span_10);
				var text_42 = only_child(button_15, true);
				reset(div_12);
				template_effect(($0, $1) => {
					set_text(text_41, $0);
					set_text(text_42, $1);
				}, [() => t(get(enVideos) ? "videosPlus" : "playlistsPlus", { n: colonne.nouvelles }), () => t("chercherAussi")]);
				delegated("click", button_15, refaire);
				append($$anchor, div_12);
			};
			if_block(node_28, ($$render) => {
				if (colonne.nouvelles) $$render(consequent_31);
			});
			append($$anchor, fragment_9);
		};
		if_block(node_26, ($$render) => {
			if (get(groupee) && !panel.blank && !panel.listing && !panel.paused && panel.videos.length) $$render(consequent_32);
		});
		var node_29 = sibling(node_26, 2);
		var consequent_34 = ($$anchor) => {
			var p_10 = root_38();
			var node_30 = child(p_10);
			Icone(node_30, { nom: "note" });
			var span_11 = sibling(node_30);
			var text_43 = child(span_11);
			var node_31 = sibling(text_43);
			var consequent_33 = ($$anchor) => {
				var button_16 = root_37();
				var text_44 = only_child(button_16, true);
				template_effect(($0) => set_text(text_44, $0), [() => t("retry")]);
				delegated("click", button_16, () => panel.resume());
				append($$anchor, button_16);
			};
			if_block(node_31, ($$render) => {
				if (get(seule) || !panel.paused && !panel.failed) $$render(consequent_33);
			});
			reset(span_11);
			reset(p_10);
			template_effect(($0) => set_text(text_43, `${$0 ?? ""} `), [() => t(PANNE[panel.failure])]);
			append($$anchor, p_10);
		};
		if_block(node_29, ($$render) => {
			if (panel.failure) $$render(consequent_34);
		});
		var div_13 = sibling(node_29, 2);
		var node_32 = child(div_13);
		var consequent_35 = ($$anchor) => {
			var p_11 = root_39();
			var text_45 = child(p_11, true);
			var small = sibling(text_45);
			var text_46 = only_child(small, true);
			var button_17 = sibling(small);
			var text_47 = only_child(button_17, true);
			reset(p_11);
			template_effect(($0, $1, $2) => {
				set_text(text_45, $0);
				set_text(text_46, $1);
				set_text(text_47, $2);
			}, [
				() => t("noCaptions"),
				() => t("noCaptionsHelp"),
				() => t("reload")
			]);
			delegated("click", button_17, () => panel.reread());
			append($$anchor, p_11);
		};
		var consequent_39 = ($$anchor) => {
			var fragment_10 = comment();
			var node_33 = first_child(fragment_10);
			var consequent_36 = ($$anchor) => {
				var p_12 = root_40();
				var text_48 = only_child(p_12, true);
				template_effect(($0) => set_text(text_48, $0), [() => t("readingCaptions")]);
				append($$anchor, p_12);
			};
			var consequent_37 = ($$anchor) => {
				var fragment_11 = root_42();
				var h3 = first_child(fragment_11);
				var text_49 = only_child(h3, true);
				var div_14 = sibling(h3, 2);
				each(div_14, 21, () => panel.suggestions, (m) => m.text, ($$anchor, m) => {
					var button_18 = root_41();
					var text_50 = child(button_18);
					var text_51 = only_child(sibling(text_50), true);
					reset(button_18);
					template_effect(() => {
						set_text(text_50, `${get(m).text ?? ""} `);
						set_text(text_51, get(m).count);
					});
					delegated("click", button_18, () => panel.type(get(m).text));
					append($$anchor, button_18);
				});
				reset(div_14);
				template_effect(($0, $1) => {
					set_attribute(h3, "title", $0);
					set_text(text_49, $1);
				}, [() => t("suggestionsHint"), () => t("suggestions")]);
				append($$anchor, fragment_11);
			};
			var consequent_38 = ($$anchor) => {
				var p_13 = root_43();
				var text_52 = only_child(p_13, true);
				template_effect(($0) => set_text(text_52, $0), [() => t("ecrivez")]);
				append($$anchor, p_13);
			};
			if_block(node_33, ($$render) => {
				if (get(seule) && panel.queued) $$render(consequent_36);
				else if (panel.suggestions.length) $$render(consequent_37, 1);
				else if (panel.source && !panel.failure) $$render(consequent_38, 2);
			});
			append($$anchor, fragment_10);
		};
		if_block(node_32, ($$render) => {
			if (get(muette)) $$render(consequent_35);
			else if (panel.blank) $$render(consequent_39, 1);
		});
		var node_34 = sibling(node_32, 2);
		each(node_34, 17, () => get(groupes).slice(0, get(vues)), ({ video, result }) => video.id, ($$anchor, $$item) => {
			let video = () => get($$item).video;
			let result = () => get($$item).result;
			var section = root_48();
			var node_35 = child(section);
			var consequent_40 = ($$anchor) => {
				var button_19 = root_44();
				var img = child(button_19);
				var span_12 = sibling(img);
				var b = child(span_12);
				var text_53 = only_child(b, true);
				var text_54 = only_child(sibling(b));
				reset(span_12);
				reset(button_19);
				template_effect(($0, $1, $2) => {
					set_attribute(img, "src", $0);
					set_attribute(b, "title", video().title);
					set_text(text_53, video().title);
					set_text(text_54, `${$1 ?? ""}${$2 ?? ""}`);
				}, [
					() => thumbnailUrl(video().id),
					() => quand(video()),
					() => t("passages", { n: result().passages })
				]);
				delegated("click", button_19, (e) => aller(result().hits[0], e));
				append($$anchor, button_19);
			};
			if_block(node_35, ($$render) => {
				if (!get(seule)) $$render(consequent_40);
			});
			var ol = sibling(node_35, 2);
			each(ol, 21, () => result().hits.slice(0, get(ouvertes)[video().id] ?? get(premiers)), (hit) => `${hit.line}-${hit.time}`, ($$anchor, hit) => {
				const joue =   user_derived(() => panel.playing === get(hit));
				var li = root_46();
				var button_20 = child(li);
				var time = child(button_20);
				var text_55 = only_child(time, true);
				var span_13 = sibling(time);
				each(span_13, 21, () => pieces(get(hit).text, get(hit).marks), index, ($$anchor, p) => {
					var fragment_12 = comment();
					var node_36 = first_child(fragment_12);
					var consequent_41 = ($$anchor) => {
						var mark = root_45();
						var text_56 = only_child(mark, true);
						template_effect(() => set_text(text_56, get(p).text));
						append($$anchor, mark);
					};
					var alternate = ($$anchor) => {
						var text_57 = text();
						template_effect(() => set_text(text_57, get(p).text));
						append($$anchor, text_57);
					};
					if_block(node_36, ($$render) => {
						if (get(p).marked) $$render(consequent_41);
						else $$render(alternate, -1);
					});
					append($$anchor, fragment_12);
				});
				reset(span_13);
				reset(button_20);
				var button_21 = sibling(button_20, 2);
				var node_37 = child(button_21);
				{
					let $0 =   user_derived(() => get(copie) === get(hit) ? "coche" : "copier");
					Icone(node_37, {
						get nom() {
							return get($0);
						},
						taille: 16
					});
				}
				reset(button_21);
				reset(li);
				template_effect(($0, $1, $2, $3) => {
					set_class(li, 1, clsx({
						"ta-choisi": panel.hits[panel.selected] === get(hit),
						"ta-joue": get(joue)
					}));
					set_attribute(button_20, "aria-current", get(joue) ? "true" : void 0);
					set_attribute(button_20, "title", $0);
					set_text(text_55, $1);
					set_attribute(button_21, "aria-label", $2);
					set_attribute(button_21, "title", $3);
				}, [
					() => t("newTab"),
					() => horloge(get(hit).time),
					() => get(copie) === get(hit) ? t("copied") : t("copyLink"),
					() => get(copie) === get(hit) ? t("copied") : t("copyLink")
				]);
				delegated("click", button_20, (e) => aller(get(hit), e));
				delegated("click", button_21, () => copier(get(hit)));
				append($$anchor, li);
			});
			reset(ol);
			var node_38 = sibling(ol, 2);
			var consequent_42 = ($$anchor) => {
				var button_22 = root_47();
				var text_58 = only_child(button_22, true);
				template_effect(($0) => set_text(text_58, $0), [() => t("more", { n: Math.min(100, result().hits.length - (get(ouvertes)[video().id] ?? get(premiers))) })]);
				delegated("click", button_22, () => get(ouvertes)[video().id] = (get(ouvertes)[video().id] ?? get(premiers)) + 100);
				append($$anchor, button_22);
			};
			if_block(node_38, ($$render) => {
				if (result().hits.length > (get(ouvertes)[video().id] ?? get(premiers))) $$render(consequent_42);
			});
			reset(section);
			append($$anchor, section);
		});
		var node_39 = sibling(node_34, 2);
		var consequent_43 = ($$anchor) => {
			var button_23 = root_49();
			var text_59 = only_child(button_23, true);
			template_effect(($0) => set_text(text_59, $0), [() => t("moreVideos", { n: Math.min(30, get(groupes).length - get(vues)) })]);
			delegated("click", button_23, () => set(vues, get(vues) + 30));
			append($$anchor, button_23);
		};
		if_block(node_39, ($$render) => {
			if (get(groupes).length > get(vues)) $$render(consequent_43);
		});
		reset(div_13);
		bind_this(div_13, ($$value) => corps = $$value, () => corps);
		var node_40 = sibling(div_13, 2);
		var consequent_45 = ($$anchor) => {
			var footer = root_52();
			var node_41 = child(footer);
			var consequent_44 = ($$anchor) => {
				var fragment_14 = root_50();
				var button_24 = first_child(fragment_14);
				var node_42 = child(button_24);
				Icone(node_42, { nom: "arret" });
				var text_60 = sibling(node_42, 1, true);
				reset(button_24);
				var text_61 = only_child(sibling(button_24, 2), true);
				template_effect(($0, $1) => {
					set_text(text_60, $0);
					set_text(text_61, $1);
				}, [() => t("reelStop"), () => t("reelNow", {
					i: panel.reel.index + 1,
					n: panel.reel.hits.length
				})]);
				delegated("click", button_24, () => panel.stopReel());
				append($$anchor, fragment_14);
			};
			var alternate_1 = ($$anchor) => {
				var button_25 = root_51();
				var node_43 = child(button_25);
				Icone(node_43, { nom: "lire" });
				var text_62 = sibling(node_43, 1, true);
				reset(button_25);
				template_effect(($0) => set_text(text_62, $0), [() => t("reel")]);
				delegated("click", button_25, () => panel.startReel());
				append($$anchor, button_25);
			};
			if_block(node_41, ($$render) => {
				if (panel.reel) $$render(consequent_44);
				else $$render(alternate_1, -1);
			});
			var button_26 = sibling(node_41, 2);
			Icone(child(button_26), { nom: "haut" });
			reset(button_26);
			var button_27 = sibling(button_26, 2);
			Icone(child(button_27), { nom: "bas" });
			reset(button_27);
			reset(footer);
			template_effect(($0, $1, $2, $3) => {
				set_attribute(button_26, "aria-label", $0);
				set_attribute(button_26, "title", $1);
				set_attribute(button_27, "aria-label", $2);
				set_attribute(button_27, "title", $3);
			}, [
				() => t("previous"),
				() => t("previous"),
				() => t("next"),
				() => t("next")
			]);
			delegated("click", button_26, () => panel.reel ? panel.moveReel(-1) : pas(-1));
			delegated("click", button_27, () => panel.reel ? panel.moveReel(1) : pas(1));
			append($$anchor, footer);
		};
		if_block(node_40, ($$render) => {
			if (panel.hits.length || panel.reel) $$render(consequent_45);
		});
		reset(aside);
		template_effect(($0, $1, $2, $3, $4) => {
			set_class(aside, 1, clsx(["ta-rep", ($$props.lecture ? colonne.repliee : !colonne.ouverte) && "ta-rep--repliee"]));
			set_attribute(aside, "aria-label", $0);
			set_attribute(button, "aria-label", $1);
			set_text(text$1, $2);
			set_value(input, panel.text);
			set_attribute(input, "placeholder", $3);
			set_attribute(input, "aria-label", $4);
		}, [
			() => t("repereNom"),
			() => t($$props.lecture ? "reduire" : "fermerRepere"),
			() => t("repereDit"),
			() => panel.meaning ? t("placeholderMeaning") : t("placeholderWord"),
			() => panel.meaning ? t("placeholderMeaning") : t("placeholderWord")
		]);
		delegated("click", button, () => $$props.lecture ? colonne.replier(true) : colonne.fermer());
		delegated("input", input, (e) => panel.type(e.currentTarget.value));
		delegated("keydown", input, touche);
		append($$anchor, aside);
		pop();
	}
	delegate([
		"click",
		"input",
		"keydown",
		"change"
	]);

	var root =   from_tree([[
		"h1",
		{ class: "ta-titre" },
		" "
	]]);
	var root_1 =   from_tree([[
		"p",
		{ role: "status" },
		" "
	], [
		"button",
		{
			type: "button",
			class: "ta-bouton ta-bouton--fort"
		},
		" "
	]], 1);
	var root_2 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton ta-bouton--fort"
		},
		" "
	]]);
	var root_3 =   from_tree([
		[
			"h1",
			{ class: "ta-titre" },
			" "
		],
		" ",
		,
	], 1);
	var root_4 =   from_tree([[
		"a",
		{ class: "ta-bouton" },
		" "
	]]);
	var root_5 =   from_tree([
		,
		,
		" ",
		[
			"a",
			null,
			" "
		]
	], 1);
	var root_6 =   from_tree([
		[
			"h1",
			{ class: "ta-titre" },
			" "
		],
		" ",
		,
	], 1);
	var root_7 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-bouton"
		},
		" "
	]]);
	var root_8 =   from_tree([[
		"button",
		{
			type: "button",
			class: "ta-rond ta-deplier",
			title: "Repère"
		},
		,
	]]);
	var root_9 =   from_tree([
		[
			"div",
			null,
			[
				"div",
				null,
				,
			]
		],
		" ",
		,
	], 1);
	var root_10 =   from_tree([
		,
		,
		" ",
		,
	], 1);
	function App($$anchor, $$props) {
		push($$props, true);
		let corps =   state(void 0);

		const route =   user_derived(() => chemin.route);
		const login =   user_derived(() => get(route) && get(route).vue !== "archives" ? get(route).login : void 0);

		const refusee =   user_derived(() => {
			acces.version;
			return !!get(route) && get(route).vue !== "archives" && !(get(login) && suit(get(login)));
		});
		let chaine =   state(void 0);
		user_pre_effect(() => {
			const l = acces.etat === "oui" && !get(refusee) ? get(login) : void 0;
			acces.version;
			untrack(() => {
				set(chaine, l ? new Chaine$1(l) : void 0);
				get(chaine)?.ouvrir(get(route)?.vue === "lecture" ? 0 : void 0);
			});
		});
		user_effect(() => {
			pilote.ouvrir = (video, t, liste) => {
				const ici = chemin.route;
				const o = colonne.origines.get(video);
				const vers = {
					vue: "lecture",
					login: o?.login ?? colonne.login,
					liste: liste && !liste.startsWith("ens") ? liste : o?.liste ?? (ici?.vue === "lecture" ? ici.liste : void 0),
					video,
					t,
					file: ici?.vue === "lecture" && ici.video === video && ici.file || void 0
				};
				chemin.aller(vers);
			};
		});
		const lit =   user_derived(() => get(route)?.vue === "lecture" && acces.etat === "oui" && !get(refusee));
		user_effect(() => {
			if (get(lit)) colonne.montee = true;
		});

		const ascenseur = (el) => {
			const o = new ResizeObserver(() => el.style.setProperty("--ta-ascenseur", `${Math.min(24, el.offsetWidth - el.clientWidth)}px`));
			o.observe(el);
			return () => o.disconnect();
		};
		const cle =   user_derived(() => get(route) ? adresse({
			...get(route),
			...get(route).vue === "lecture" ? { t: void 0 } : {}
		}) : "");
		user_effect(() => {
			const k = get(cle);
			const el = get(corps);
			if (!el || !k) return;
			el.scrollTop = chemin.hauteurs.get(k) ?? 0;
			const voulu = chemin.hauteurs.get(k) ?? 0;
			let n = 0;
			const encore = setInterval(() => {
				if (el.scrollTop < voulu && ++n < 15) el.scrollTop = voulu;
				else clearInterval(encore);
			}, 60);
			const noter = () => {
				if (!n || el.scrollTop) chemin.hauteurs.set(k, el.scrollTop);
			};
			el.addEventListener("scroll", noter, { passive: true });
			return () => {
				clearInterval(encore);
				el.removeEventListener("scroll", noter);
			};
		});
		const titre =   user_derived(() => {
			if (get(route)?.vue === "chaine") return t("archivesDe", { nom: get(chaine)?.streamer?.nom ?? get(route).login });
			return t("archives");
		});
		user_effect(() => {
			if (!get(route) || get(route).vue === "lecture") return;
			return tenirTitre(`${get(titre)} - Twitch`);
		});
		var fragment = root_10();
		var node = first_child(fragment);
		var consequent_10 = ($$anchor) => {
			var fragment_1 = root_9();
			var div = first_child(fragment_1);
			var div_1 = child(div);
			var node_1 = child(div_1);
			var consequent_1 = ($$anchor) => {
				var fragment_2 = comment();
				var node_2 = first_child(fragment_2);
				var consequent = ($$anchor) => {
					var h1 = root();
					var text = only_child(h1, true);
					template_effect(($0) => set_text(text, $0), [() => t("archives")]);
					append($$anchor, h1);
				};
				if_block(node_2, ($$render) => {
					if (get(route).vue !== "lecture") $$render(consequent);
				});
				append($$anchor, fragment_2);
			};
			var consequent_3 = ($$anchor) => {
				var fragment_3 = root_3();
				var h1_1 = first_child(fragment_3);
				var text_1 = only_child(h1_1, true);
				var node_3 = sibling(h1_1, 2);
				{
					let $0 =   user_derived(() => t("accesTitre"));
					let $1 =   user_derived(() => t("accesTexte"));
					Vide(node_3, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var fragment_4 = comment();
							var node_4 = first_child(fragment_4);
							var consequent_2 = ($$anchor) => {
								var fragment_5 = root_1();
								var p = first_child(fragment_5);
								var text_2 = only_child(p, true);
								var button = sibling(p);
								var text_3 = only_child(button, true);
								template_effect(($0, $1) => {
									set_text(text_2, $0);
									set_text(text_3, $1);
								}, [() => t("coupee"), () => t("rechargerPage")]);
								delegated("click", button, () => location.reload());
								append($$anchor, fragment_5);
							};
							var alternate = ($$anchor) => {
								var button_1 = root_2();
								var text_4 = only_child(button_1, true);
								template_effect(($0) => set_text(text_4, $0), [() => t("autoriserAcces")]);
								delegated("click", button_1, function(...$$args) {
									demanderAcces?.apply(this, $$args);
								});
								append($$anchor, button_1);
							};
							if_block(node_4, ($$render) => {
								if (acces.coupee) $$render(consequent_2);
								else $$render(alternate, -1);
							});
							append($$anchor, fragment_4);
						},
						$$slots: { default: true }
					});
				}
				template_effect(($0) => set_text(text_1, $0), [() => t("archives")]);
				append($$anchor, fragment_3);
			};
			var consequent_5 = ($$anchor) => {
				var fragment_6 = root_6();
				var h1_2 = first_child(fragment_6);
				var text_5 = only_child(h1_2, true);
				var node_5 = sibling(h1_2, 2);
				{
					let $0 =   user_derived(() => get(login) ? t("pasSuivie", { nom: get(login) }) : t("videoSansChaine"));
					let $1 =   user_derived(() => t("limiteSuivies"));
					Vide(node_5, {
						get titre() {
							return get($0);
						},
						get texte() {
							return get($1);
						},
						children: ($$anchor, $$slotProps) => {
							var fragment_7 = root_5();
							var node_6 = first_child(fragment_7);
							var consequent_4 = ($$anchor) => {
								var a = root_4();
								var text_6 = only_child(a, true);
								template_effect(($0) => {
									set_attribute(a, "href", `https://www.twitch.tv/${get(login) ?? ""}`);
									set_text(text_6, $0);
								}, [() => t("voirChaineTwitch")]);
								append($$anchor, a);
							};
							if_block(node_6, ($$render) => {
								if (get(login)) $$render(consequent_4);
							});
							var a_1 = sibling(node_6, 2);
							attribute_effect(a_1, ($0) => ({
								class: "ta-bouton",
								...$0
							}), [() => lien({
								vue: "archives",
								onglet: "favoris"
							})]);
							var text_7 = only_child(a_1, true);
							template_effect(($0) => set_text(text_7, $0), [() => t("vosArchives")]);
							append($$anchor, fragment_7);
						},
						$$slots: { default: true }
					});
				}
				template_effect(($0) => set_text(text_5, $0), [() => t("archives")]);
				append($$anchor, fragment_6);
			};
			var alternate_2 = ($$anchor) => {
				var fragment_8 = comment();
				var node_7 = first_child(fragment_8);
				{
					const failed = ($$anchor, _ = noop, recommencer = noop) => {
						{
							let $0 =   user_derived(() => t("pageRatee"));
							let $1 =   user_derived(() => t("imprevu"));
							Vide($$anchor, {
								get titre() {
									return get($0);
								},
								get texte() {
									return get($1);
								},
								children: ($$anchor, $$slotProps) => {
									var button_2 = root_7();
									var text_8 = only_child(button_2, true);
									template_effect(($0) => set_text(text_8, $0), [() => t("retry")]);
									delegated("click", button_2, function(...$$args) {
										recommencer()?.apply(this, $$args);
									});
									append($$anchor, button_2);
								},
								$$slots: { default: true }
							});
						}
					};
					boundary(node_7, {
						onerror: (e) => console.error("Archives", e),
						failed
					}, ($$anchor) => {
						var fragment_10 = comment();
						var node_8 = first_child(fragment_10);
						var consequent_6 = ($$anchor) => {
							Archives($$anchor, {
								get onglet() {
									return get(route).onglet;
								},
								get jeu() {
									return get(route).jeu;
								}
							});
						};
						var consequent_8 = ($$anchor) => {
							var fragment_12 = comment();
							var node_9 = first_child(fragment_12);
							var consequent_7 = ($$anchor) => {
								var fragment_13 = comment();
								key(first_child(fragment_13), () => get(chaine), ($$anchor) => {
									Chaine($$anchor, {
										get chaine() {
											return get(chaine);
										},
										get liste() {
											return get(route).liste;
										}
									});
								});
								append($$anchor, fragment_13);
							};
							if_block(node_9, ($$render) => {
								if (get(chaine)) $$render(consequent_7);
							});
							append($$anchor, fragment_12);
						};
						var alternate_1 = ($$anchor) => {
							Lecture($$anchor, {
								get route() {
									return get(route);
								},
								get chaine() {
									return get(chaine);
								}
							});
						};
						if_block(node_8, ($$render) => {
							if (get(route).vue === "archives") $$render(consequent_6);
							else if (get(route).vue === "chaine") $$render(consequent_8, 1);
							else $$render(alternate_1, -1);
						});
						append($$anchor, fragment_10);
					});
				}
				append($$anchor, fragment_8);
			};
			if_block(node_1, ($$render) => {
				if (acces.etat === "attente") $$render(consequent_1);
				else if (acces.etat !== "oui") $$render(consequent_3, 1);
				else if (get(refusee)) $$render(consequent_5, 2);
				else $$render(alternate_2, -1);
			});
			reset(div_1);
			reset(div);
			bind_this(div, ($$value) => set(corps, $$value), () => get(corps));
			attach(div, () => ascenseur);
			var node_11 = sibling(div, 2);
			var consequent_9 = ($$anchor) => {
				var button_3 = root_8();
				Icone(child(button_3), { nom: "deplier" });
				reset(button_3);
				template_effect(($0) => set_attribute(button_3, "aria-label", $0), [() => t("afficherRepere")]);
				delegated("click", button_3, () => colonne.replier(false));
				append($$anchor, button_3);
			};
			if_block(node_11, ($$render) => {
				if (get(lit) && colonne.repliee) $$render(consequent_9);
			});
			template_effect(() => {
				set_class(div, 1, clsx(["ta-corps", get(lit) && "ta-corps--lecture"]));
				set_class(div_1, 1, clsx(get(lit) ? "ta-page-lecture" : "ta-page"));
			});
			append($$anchor, fragment_1);
		};
		if_block(node, ($$render) => {
			if (get(route)) $$render(consequent_10);
		});
		var node_13 = sibling(node, 2);
		var consequent_11 = ($$anchor) => {
			Repere($$anchor, { get lecture() {
				return get(lit);
			} });
		};
		if_block(node_13, ($$render) => {
			if (colonne.montee && acces.etat === "oui" && !get(refusee)) $$render(consequent_11);
		});
		append($$anchor, fragment);
		pop();
	}
	delegate(["click"]);

	var bloc;
	var seule;

	var montree = false;
	var attend = false;
	var dit = false;
	var bienvenueVue = () => {
		try {
			return localStorage.getItem("tse:roue") === "vu";
		} catch {
			return true;
		}
	};
	var ranger = () => {
		bloc?.remove();
		seule?.remove();
		bloc = seule = void 0;
		montree = dit = false;
	};
	var eteindre = () => {
		dit = true;
		bloc?.replaceChildren(el("p", "tse-bulle-texte", t("desactivees")));
		if (seule) setTimeout(ranger, 9e3);
		refuser();
	};
	var autoriser = async () => {
		if (attend) return;
		attend = true;
		const oui = await demanderAcces();
		attend = false;
		if (acces.coupee) return void bloc?.replaceChildren(el("p", "tse-bulle-texte", t("coupee")), el("div", "ta-bulle-choix", bouton$1(t("rechargerPage"), () => location.reload(), true)));
		if (oui === false) eteindre();
	};
	var bouton$1 = (texte, clic, fort = false) => {
		const b = el("button", `ta-bulle-bouton${fort ? " ta-bulle-bouton--fort" : ""}`, texte);
		b.type = "button";
		b.addEventListener("click", clic);
		return b;
	};
	var proposer = (titre) => el("div", titre ? "ta-bulle ta-bulle--jointe" : "ta-bulle", ...titre ? [el("p", "tse-bulle-titre", t("bulleTitre"))] : [], el("p", "tse-bulle-texte", t("bulleTexte")), el("div", "ta-bulle-choix", bouton$1(t("autoriser"), () => void autoriser(), true), bouton$1(t("nonMerci"), eteindre)));
	function aSoi() {
		const croix = el("button", "tse-bulle-croix", "×");
		croix.type = "button";
		croix.title = t("fermer");
		croix.setAttribute("aria-label", t("fermer"));
		croix.addEventListener("click", () => {
			const repondu = dit;
			ranger();
			if (!repondu) refuser();
		});
		const fleche = el("span", "tse-bulle-fleche");
		fleche.setAttribute("aria-hidden", "true");
		const pastille = el("span", "tse-bulle-pastille", "▶");
		pastille.setAttribute("aria-hidden", "true");
		bloc = proposer(false);
		const b = el("div", "tse-bulle", fleche, el("div", "tse-bulle-tete", pastille, el("p", "tse-bulle-titre", t("bulleNouveau")), croix), bloc);
		b.id = "tse-bulle-archives";
		b.setAttribute("role", "status");
		return b;
	}

	function placer$1(b, r) {
		const gauche = Math.max(8, Math.min(document.querySelector("#side-nav")?.getBoundingClientRect().left ?? r.left, innerWidth - b.offsetWidth - 8));
		const poser = (e, cle, n) => {
			const v = `${Math.round(n)}px`;
			if (e.style[cle] !== v) e.style[cle] = v;
		};
		poser(b, "left", gauche);
		poser(b, "top", r.bottom + 10);
		poser(b.querySelector(".tse-bulle-fleche"), "left", Math.max(14, Math.min(b.offsetWidth - 26, r.left + r.width / 2 - gauche - 6)));
	}
	var bulle = {

		retraduire() {
			if (dit || attend) return;
			bloc?.remove();
			seule?.remove();
			bloc = seule = void 0;
		},
		tenir() {
			if (attend) return;
			if (acces.etat !== "demander" && !dit) {
				if (bloc) ranger();
				return;
			}
			if (acces.etat === "oui") return ranger();
			const bienvenue = document.getElementById("tse-bulle");
			if (bienvenue && !seule) {
				if (dit && !bloc) return;
				bloc ??= proposer(true);
				if (bloc.parentElement !== bienvenue) bienvenue.append(bloc);
				montree = true;
				return;
			}
			if (montree) {
				if (!bienvenueVue()) return;
				const repondu = dit;
				ranger();
				if (!repondu) refuser();
				return;
			}
			if (!bienvenueVue()) return;
			const r = document.getElementById("tse-roue")?.getBoundingClientRect();
			if (!r?.width || document.body.classList.contains("tse-loading")) return void seule?.remove();
			if (dit && !seule) return;
			seule ??= aSoi();
			if (!seule.isConnected) document.body.append(seule);
			placer$1(seule, r);
		}
	};

	var n = (balise, a) => {
		const e = document.createElementNS("http://www.w3.org/2000/svg", balise);
		for (const [k, v] of Object.entries(a)) e.setAttribute(k, v);
		return e;
	};
	var COCHE = () => {
		const s = n("svg", {
			class: "ta-icone",
			width: "14",
			height: "14",
			viewBox: "0 0 24 24",
			fill: "currentColor",
			role: "img",
			"aria-label": `${t("vue")},`
		});
		s.append(n("path", { d: TRACES.coche }));
		return s;
	};
	var PAROLE = () => {
		const s = n("svg", {
			class: "ta-icone",
			width: "11",
			height: "11",
			viewBox: "0 0 24 24",
			fill: "currentColor",
			"aria-hidden": "true"
		});
		s.append(n("path", { d: TRACES.parole }));
		return s;
	};
	var YT = () => {
		const s = n("svg", {
			class: "ta-yt",
			width: "16",
			height: "11",
			viewBox: "0 0 16 11",
			"aria-hidden": "true"
		});
		s.append(n("rect", {
			width: "16",
			height: "11",
			rx: "3",
			fill: "#f03"
		}), n("path", {
			d: "M6.4 3.1v4.8l4.1-2.4z",
			fill: "#fff"
		}));
		return s;
	};
	var lier = (a, r) => {
		a.href = adresse(r);
		a.addEventListener("click", chemin.clic(r));
	};

	var mot = (copie, texte) => {
		const noeuds = document.createTreeWalker(copie, NodeFilter.SHOW_TEXT);
		let pose = false;
		while (noeuds.nextNode()) {
			if (!noeuds.currentNode.textContent.trim()) continue;
			noeuds.currentNode.textContent = pose ? "" : texte;
			pose = true;
		}
	};
	var nettoyer = (copie) => {
		for (const e of [copie, ...copie.querySelectorAll("*")]) for (const a of [
			"id",
			"data-a-target",
			"data-test-selector",
			"aria-selected",
			"aria-current",
			"aria-describedby",
			"aria-labelledby"
		]) e.removeAttribute(a);
	};
	var haut;
	var modele = null;
	function tenirHaut() {
		const parcourir = document.querySelector("a[data-a-target=\"browse-link\"]");
		if (!parcourir || acces.etat !== "oui" && acces.etat !== "demander") {
			parcourir?.removeAttribute("data-tse-repos");
			haut?.remove();
			return;
		}
		let boite = parcourir;
		while (boite.parentElement && boite.parentElement.children.length === 1 && !boite.parentElement.matches("nav")) boite = boite.parentElement;
		if (haut?.isConnected && haut.previousElementSibling === boite && modele === boite) return actifHaut(parcourir);
		haut?.remove();
		modele = boite;
		haut = boite.cloneNode(true);
		nettoyer(haut);
		haut.id = "tse-archives-haut";
		const a = haut.matches("a") ? haut : haut.querySelector("a");
		if (!boite.textContent.trim()) {
			a.replaceChildren(YT());
			a.title = t("archives");
		} else mot(haut, t("archives"));
		a.addEventListener("click", (e) => chemin.clic(porte())(e));
		a.addEventListener("pointerenter", () => {
			if (acces.etat === "oui" && !alerte.neuves.length) favoris.voir(6);
		});
		boite.after(haut);
		actifHaut(parcourir);
	}
	var porte = () => ({
		vue: "archives",
		onglet: alerte.neuves.length ? "liste" : "favoris"
	});
	function actifHaut(parcourir) {
		sonnerHaut();
		const ici = !!chemin.route;
		if (haut.dataset.ici === String(ici)) return;
		haut.dataset.ici = String(ici);
		parcourir.toggleAttribute("data-tse-repos", ici);
	}

	function sonnerHaut() {
		const n = new Set(alerte.neuves.map((a) => a.id)).size, a = haut.matches("a") ? haut : haut.querySelector("a");
		const nom = n ? t("archivesAlertes", { n }) : t("archives");
		if (a.getAttribute("aria-label") === nom && a.getAttribute("href") === adresse(porte())) return;
		a.setAttribute("aria-label", nom);
		a.href = adresse(porte());
		a.querySelector(".ta-badge")?.remove();
		a.classList.toggle("ta-sonne", n > 0);
		if (n) {
			const b = el("span", "ta-badge", n > 9 ? "9+" : String(n));
			b.setAttribute("aria-hidden", "true");
			a.append(b);
		}
	}
	var onglet;
	var ongletDe = "";
	var demandes =   new Map();
	var connait = (login) => {
		let p = demandes.get(login);
		if (!p) {
			p = (async () => {
				const deja = await sourcesConnues(login);
				if (deja !== void 0) return deja;
				const s = (await streamers([login])).get(login);
				return s ? (await sourcesDe(s)).length > 0 : false;
			})().catch(() => {
				setTimeout(() => {
					demandes.delete(login);
					if (ongletDe === login && !onglet) ongletDe = "";
				}, 2e4);
				return false;
			});
			demandes.set(login, p);
		}
		return p;
	};

	var bouton = {
		login: "",
		oui: false,
		depuis: 0
	};
	function lireBouton(login) {
		if (document.querySelector("[data-a-target=\"login-button\"]")) return;
		const b = document.querySelectorAll("main [data-a-target=\"follow-button\"], main [data-a-target=\"unfollow-button\"]");
		const oui = b[0]?.dataset.aTarget === "unfollow-button";
		if (b.length !== 1 || bouton.login !== login || bouton.oui !== oui) {
			bouton = {
				login,
				oui,
				depuis: b.length === 1 ? Date.now() : 1e400
			};
			return;
		}
		if (Date.now() - bouton.depuis > 1500) noterBouton(login, oui);
	}
	function tenirOnglet() {
		const videos = document.querySelector("a[data-a-target=\"channel-home-tab-Videos\"]");
		const login = videos?.getAttribute("href")?.match(/^(?:https:\/\/www\.twitch\.tv)?\/([a-z0-9_]{1,25})\/videos/i)?.[1]?.toLowerCase();
		if (!videos || !login || acces.etat !== "oui") {
			onglet?.remove();
			return;
		}
		lireBouton(login);
		if (!suit(login)) {
			onglet?.remove();
			onglet = void 0;
			ongletDe = "";
			return;
		}
		const li = videos.closest("li") ?? videos.parentElement;
		if (onglet && ongletDe === login) {
			if (onglet.isConnected) return;
			li.after(onglet);
			return;
		}
		onglet?.remove();
		onglet = void 0;
		ongletDe = login;
		connait(login).then((oui) => {
			if (!oui || ongletDe !== login || onglet) return;
			const n = ([...li.parentElement.children].find((x) => x.querySelector("a[aria-selected=\"false\"]")) ?? li).cloneNode(true);
			nettoyer(n);
			for (const s of n.querySelectorAll("svg")) s.remove();
			mot(n, t("archives"));
			n.id = "tse-archives-onglet";
			const a = n.querySelector("a");
			a.setAttribute("role", "tab");
			a.setAttribute("aria-selected", "false");
			lier(a, {
				vue: "chaine",
				login
			});
			onglet = n;
			if (li.isConnected) li.after(n);
		});
	}
	var SUIVIES = "[aria-label=\"Chaînes suivies\"], [aria-label=\"Followed Channels\"], [aria-label=\"Kanäle, denen du folgst\"], [aria-label=\"Canales que sigues\"], [aria-label=\"Canais seguidos\"], [aria-label=\"Canais que segues\"], [class*=\"followed-side-nav-header\"], a[data-test-selector=\"followed-channel\"]";
	var DIX = 10, PLUS = 20;

	var PROPOSEES = "[data-test-selector=\"recommended-channel\"], [data-test-selector=\"similarity-channel\"]";
	var barre;
	var cartes = [];
	var etendue = false;
	var lueLe = 0;
	var enCours = false;

	var tour = 0;
	vues.quand(() => {
		if (barre) peindreBarre();
	});
	alerte.quand(() => {
		if (barre) peindreBarre();
		if (haut?.isConnected) sonnerHaut();
	});

	function accorder(hote, neufs) {
		const foyer = document.activeElement;
		const dedans = foyer instanceof HTMLElement && hote.contains(foyer);
		neufs.forEach((n, i) => {
			const a = hote.children[i];
			if (!a) hote.append(n);
			else if (!a.isEqualNode(n)) a.replaceWith(n);
		});
		while (hote.children.length > neufs.length) hote.lastElementChild.remove();
		if (dedans && !foyer.isConnected) neufs.find((n) => n.tagName === foyer.tagName && n.getAttribute("href") === foyer.getAttribute("href"))?.focus({ preventScroll: true });
	}
	function peindreBarre() {
		if (!barre) {
			barre = el("div", "ta-barre-laterale");
			barre.id = "tse-archives-barre";
			barre.setAttribute("role", "group");
		}
		barre.setAttribute("aria-label", t("dernieresArchives"));
		const siennes = cartes.filter((c) => suit(c.streamer.login));
		const neufs = [el("h3", "ta-bl-titre", el("span", "", t("dernieresArchives")), YT())];
		for (const c of siennes.slice(0, etendue ? PLUS : DIX)) {
			const a = el("a", "ta-bl-carte");
			const ouverte = !c.source.partielle || listeVod(c.playlist?.titre ?? "");
			lier(a, {
				vue: "lecture",
				login: c.streamer.login,
				liste: ouverte ? c.playlist?.id : void 0,
				video: c.video.id
			});
			const vue = vues.est(c.video.id);
			const ou = c.playlist && nomListe(c.playlist);
			const mots = alerte.de(c.video.id), motsDits = mots.map((mot) => t("motDit", { mot })).join("\n");
			a.title = `${c.streamer.nom} · ${c.video.titre}\n${ou ? `${ou}\n` : ""}${ilYA(c.video.le)}${vue ? ` · ${t("dejaVue")}` : ""}${mots.length ? `\n${motsDits}` : ""}`;
			const img = el("img", "ta-avatar");
			Object.assign(img, {
				src: c.streamer.avatar,
				alt: "",
				width: 30,
				height: 30,
				loading: "lazy",
				decoding: "async"
			});
			img.addEventListener("error", () => {
				const l = el("span", "ta-avatar ta-avatar--lettre", c.streamer.nom.slice(0, 1).toUpperCase());
				img.replaceWith(l);
			});
			a.append(img, el("b", "", c.streamer.nom), el("time", "ta-bl-quand", ...vue ? [COCHE()] : [], ilYACourt(c.video.le)), el("small", "", ou || c.video.titre));
			if (mots.length) {
				const b = el("span", "ta-bl-mot", PAROLE(), el("span", "ta-invisible", motsDits));
				a.append(b);
			}
			neufs.push(a);
		}
		if (siennes.length > DIX) {
			const b = el("button", "ta-lien ta-bl-plus", t(etendue ? "moins" : "plus"));
			b.type = "button";
			b.addEventListener("click", () => {
				etendue = !etendue;
				peindreBarre();
			});
			neufs.push(b);
		}
		accorder(barre, neufs);
	}
	var DEMI = 18e5;

	var aJour = (b) => {
		if (Date.now() - b.le > (b.v.manquees ? DEMI / 6 : DEMI)) return false;
		const connues = new Set(b.v.chaines);
		return b.v.chaines.length >= 600 || suivies().every((l) => connues.has(l));
	};

	async function lireBarre() {
		if (enCours || document.hidden) return;
		enCours = true;
		try {
			const ici = tour, g = await barreGardee();
			if (ici !== tour) return;
			if (g && g.le !== lueLe) {
				lueLe = g.le;
				cartes = g.v.cartes;
				peindreBarre();
			}
			if (g && aJour(g) || !suivies().length) return;
			await navigator.locks.request("tse-archives-barre", { ifAvailable: true }, async (verrou) => {
				if (!verrou) return;
				const debut = tour;
				const neuve = await pourLaBarre(PLUS, cartes, (c) => {
					if (debut === tour) {
						cartes = c;
						peindreBarre();
					}
				}, Math.min(alerte.depuis(g?.le), manques.depuis(g?.le)));
				if (debut !== tour) return;
				if (!neuve.cartes.length && neuve.manquees && g) neuve.cartes = g.v.cartes;
				await garder(CLE_BARRE, neuve);
				lueLe = Date.now();
				cartes = neuve.cartes;
				peindreBarre();
			});
		} catch {} finally {
			enCours = false;
		}
	}

	function tenirRemplacees() {
		const nav = document.querySelector("#side-nav");
		const cacher = acces.etat === "oui" && !!nav?.querySelector(SUIVIES);
		for (const s of nav?.querySelectorAll(".side-nav-section") ?? []) s.toggleAttribute("data-tse-remplacee", cacher && !!s.querySelector(PROPOSEES) && !s.matches(SUIVIES) && !s.querySelector(SUIVIES));
	}
	function tenirBarre() {
		const cherche = document.querySelector("#tse-filter input")?.value.trim();
		const section = document.querySelector("#side-nav")?.querySelector(SUIVIES)?.closest(".side-nav-section");
		if (!section || acces.etat !== "oui" || !cartes.length || cherche || document.body.matches(".tse-global-mode, .tse-global-ready")) return void barre?.remove();
		if (!barre) peindreBarre();
		if (section.lastElementChild !== barre) section.append(barre);
	}
	var minute = 0, seconde = 0;
	var entrees = {
		tenir() {
			const s = Math.floor(Date.now() / 1e3);
			if (acces.etat === "oui" && s !== seconde) {
				seconde = s;
				noterBarre();
				releve.veiller(true);
				alerte.tenir(cartes);
				manques.tenir(cartes);
				if (s % 5 === 0) lireBarre();
			}
			tenirHaut();
			tenirOnglet();
			tenirRemplacees();
			tenirBarre();
			const m = Math.floor(Date.now() / 6e4);
			if (acces.etat === "oui" && m !== minute) {
				minute = m;
				if (barre && !document.hidden) peindreBarre();
			}
		},

		retraduire() {
			haut?.remove();
			onglet?.remove();
			onglet = void 0;
			ongletDe = "";
			if (barre) peindreBarre();
		},

		relire(login, ici) {
			tour++;
			demandes.delete(login);
			if (ongletDe === login) {
				onglet?.remove();
				onglet = void 0;
				ongletDe = "";
			}
			cartes = cartes.filter((c) => c.streamer.login !== login);
			if (barre) peindreBarre();
			if (ici) oublier(CLE_BARRE).catch(() => {}).then(() => lireBarre());
		},
		changer() {
			tour++;
			demandes.clear();
			onglet?.remove();
			onglet = void 0;
			ongletDe = "";
			minute = 0;
			lueLe = 0;
			cartes = [];
			barre?.remove();
			oublier(CLE_BARRE).catch(() => {}).then(() => this.tenir());
		}
	};

	var racine = document.documentElement;
	var hote = document.createElement("div");
	hote.id = "tse-archives";
	var repartir = () => {
		accueil.oublier();
		favoris.oublier();
		fonds.oublier();
		ceJour.oublier();
	};

	var aRepartir = false;
	var monte = false;
	function placer() {
		const actif = !!chemin.route;
		racine.toggleAttribute("data-tse-archives", actif);
		if (!actif) {
			hote.hidden = true;
			if (aRepartir) {
				aRepartir = false;
				repartir();
			}
			return;
		}
		hote.hidden = false;
		const main = document.querySelector("main");
		if (main && hote.parentElement !== main) main.append(hote);
		if (main && !monte) {
			monte = true;
			mount(App, { target: hote });
		}
	}
	chemin.suivre();
	var vue = "", lue = 0;
	var tenir = () => {
		if (Date.now() - lue > 900) {
			lue = Date.now();
			if (actualiser()) {
				entrees.retraduire();
				bulle.retraduire();
			}
		}
		if (location.href !== vue) {
			vue = location.href;
			chemin.relire();
			placer();
		} else if (chemin.route && !hote.isConnected) placer();
		entrees.tenir();
		bulle.tenir();
	};
	placer();
	var prevu = 0;
	new MutationObserver(() => prevu ||= requestAnimationFrame(() => {
		prevu = 0;
		tenir();
	})).observe(racine, {
		childList: true,
		subtree: true
	});
	setInterval(tenir, 1e3);
	ecouter(() => entrees.changer());
	quandChoix((login, ici) => {
		repartir();
		entrees.relire(login, ici);
	});
	quandChange((logins) => {
		for (const l of logins) entrees.relire(l, false);
		if (chemin.route) aRepartir = true;
		else repartir();
	});
	setTimeout(() => void menage(), 2e4);
})();
