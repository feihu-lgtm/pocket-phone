export const STORY_BRIDGE_CLEAR_EVENTS = [
    'GENERATION_ENDED',
    'GENERATION_STOPPED',
    'CHAT_CHANGED',
    'CHAT_LOADED',
    'MESSAGE_EDITED',
    'MESSAGE_UPDATED',
    'MESSAGE_DELETED',
    'MESSAGE_SWIPED',
    'GROUP_MEMBER_DRAFTED',
    'GROUP_WRAPPER_FINISHED',
];

export function unsubscribeHostEvents(bus, hooks) {
    for (const [name, fn] of hooks) {
        if (typeof bus?.removeListener === 'function') bus.removeListener(name, fn);
        else bus?.off?.(name, fn);
    }
    hooks.length = 0;
}

export function effectiveStoryChat(chat, type, { includeContinue = false } = {}) {
    if (!Array.isArray(chat) || !chat.length) return [];
    const replaceTypes = includeContinue ? ['swipe', 'regenerate', 'continue'] : ['swipe', 'regenerate'];
    return replaceTypes.includes(type) && !chat.at(-1)?.is_user ? chat.slice(0, -1) : chat;
}

export function bindStoryBridgeEvents({ context, onPrepare, onClear, onGenerationEnded = null }) {
    const bus = context?.eventSource;
    const types = context?.event_types ?? context?.eventTypes ?? {};
    const hooks = [];
    const listen = (name, fn) => {
        if (types[name] && typeof bus?.on === 'function') {
            bus.on(types[name], fn);
            hooks.push([types[name], fn]);
        }
    };
    if (typeof context?.setExtensionPrompt === 'function' && typeof bus?.on === 'function') {
        if (types.GENERATION_AFTER_COMMANDS) {
            listen('GENERATION_STARTED', (_t, _o, dry) => { if (!dry) onClear(); });
            listen('GENERATION_AFTER_COMMANDS', onPrepare);
        } else {
            listen('GENERATION_STARTED', onPrepare);
        }
        if (onGenerationEnded) listen('GENERATION_ENDED', onGenerationEnded);
        for (const name of STORY_BRIDGE_CLEAR_EVENTS) {
            if (name === 'GENERATION_ENDED' && onGenerationEnded) continue;
            listen(name, onClear);
        }
    }
    return () => unsubscribeHostEvents(bus, hooks);
}

// Keep narrative-only instructions in the actual request when a preset omits
// extension slots. Callers own preparation, generation lifetime and chat guards.
export function createNarrativePrompt({ getContext, key, depth = 0 }) {
    const c = getContext(), bus = c?.eventSource, types = c?.event_types ?? c?.eventTypes ?? {};
    const hooks = []; let prepared = null;
    function inject(messages, data) {
        if (data?.dryRun || ['quiet', 'impersonate'].includes(data?.type) || !Array.isArray(messages) || !prepared?.current()) return;
        const { text, onApplied } = prepared;
        if (messages.some(m => typeof m?.content === 'string' && m.content.includes(text))) { onApplied?.(); return; }
        const lastUser = messages.findLastIndex(m => m?.role === 'user');
        messages.splice(lastUser < 0 ? messages.length : lastUser, 0, {role:'system',content:text});
        onApplied?.();
    }
    function listen(name, fn, first = false) {
        if (!types[name] || !bus?.on) return;
        const add = first && typeof bus.makeFirst === 'function' ? bus.makeFirst : bus.on;
        add.call(bus, types[name], fn); hooks.push([types[name], fn]);
    }
    listen('CHAT_COMPLETION_PROMPT_READY', data => inject(data?.chat, data), true);
    listen('CHAT_COMPLETION_SETTINGS_READY', data => inject(data?.messages, data));
    function clear() { prepared = null; getContext()?.setExtensionPrompt?.(key, '', 1, depth, false, 0); }
    return {
        clear,
        set(text, current, onApplied) {
            if (!text || !current()) return;
            prepared = {text, current, onApplied};
            getContext()?.setExtensionPrompt?.(key, text, 1, depth, false, 0, () => {
                if (!current()) return false;
                onApplied?.();
                return true;
            });
        },
        destroy() { clear(); unsubscribeHostEvents(bus, hooks); },
    };
}
