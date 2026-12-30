import { JOURNAL_KEY, messageSignatures, revisionsFor, reconcileJournal, replayJournal, isMemoryHidden } from './journal.js';
import { createNarrativePrompt, bindStoryBridgeEvents, effectiveStoryChat } from './narrative-prompt.js';
import { readStoryClock } from './story-clock.js';
import { calendarDue, calendarPrompt, calendarSet } from './calendar-core.js';

export const CALENDAR_KEY = 'durian_phone_calendar';
export function createCalendarBridge({ getContext, getSettings, memory, onError = () => {} }) {
    const output = createNarrativePrompt({ getContext, key: CALENDAR_KEY, depth: 1 });
    let token = 0, pending = null, disposed = false;
    const clear = () => { token++; pending = null; output.clear(); };
    async function prepare(type = 'normal', _options, dry) {
        if (dry) return;
        clear();
        if (disposed || ['quiet', 'impersonate'].includes(type) || !getSettings().apps.calendar) return;
        const context = getContext(), metadata = context?.chatMetadata, original = messageSignatures(context?.chat || []);
        if (!metadata || !original.length) return;
        const chat = effectiveStoryChat(context.chat, type);
        const signatures = messageSignatures(chat), turn = token;
        const current = () => !disposed && token === turn && getSettings().apps.calendar && getContext()?.chatMetadata === metadata &&
            JSON.stringify(messageSignatures(getContext()?.chat || []).slice(0, signatures.length)) === JSON.stringify(signatures);
        try {
            const revisions = await revisionsFor(signatures), legacy = chat.some(isMemoryHidden) ? await revisionsFor(messageSignatures(chat, true)) : null;
            const state = replayJournal(reconcileJournal(metadata[JOURNAL_KEY], revisions, legacy).journal);
            if (!current()) return;
            const rows = calendarDue(state, readStoryClock(chat).day);
            if (!rows.length) return;
            const completionPrefix = type === 'continue' && !context.chat.at(-1)?.is_user ? signatures.slice(0, -1) : signatures;
            const receipt = { metadata, original, signatures, completionPrefix, rows, applied: false, turn };
            pending = receipt;
            output.set(calendarPrompt(rows), current, () => { if (pending === receipt) receipt.applied = true; });
        } catch (error) { onError(error); }
    }
    async function finish() {
        const receipt = pending;
        output.clear(); pending = null;
        if (!receipt?.applied || disposed || !getSettings().apps.calendar || getContext()?.chatMetadata !== receipt.metadata) return;
        const context = getContext(), signatures = messageSignatures(context?.chat || []);
        // A failed/cancelled request or a switch cannot consume a reminder.
        if (JSON.stringify(signatures) === JSON.stringify(receipt.original) ||
            JSON.stringify(signatures.slice(0, receipt.completionPrefix.length)) !== JSON.stringify(receipt.completionPrefix) ||
            !context.chat.slice(receipt.completionPrefix.length).some(m => !m.is_user && !m.is_system && String(m.mes || '').trim())) return;
        const current = () => !disposed && token === receipt.turn && getSettings().apps.calendar && getContext()?.chatMetadata === receipt.metadata &&
            JSON.stringify(messageSignatures(getContext()?.chat || [])) === JSON.stringify(signatures);
        try {
            const view = await memory.read();
            if (!current() || !view.scope) return;
            const unique = [...new Map(receipt.rows.map(row => [row.receipt, row])).values()];
            const changes = unique.filter(row => !view.state.calendar?.[row.receipt]).map(row => calendarSet(row.receipt,
                { type: 'reminder', date: row.date, stage: row.stage, eventIds: receipt.rows.filter(r => r.receipt === row.receipt).map(r => r.id) }));
            if (!changes.length) return;
            const ticket = await memory.begin(view);
            if (current()) await memory.commit(ticket, changes);
        } catch (error) { onError(error); }
    }
    const unbind = bindStoryBridgeEvents({ context: getContext(), onPrepare: prepare, onClear: clear, onGenerationEnded: finish });
    return { prepare, finish, destroy() { clear(); disposed = true; output.destroy(); unbind(); } };
}
