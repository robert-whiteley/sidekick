import { createContext } from 'react';

/** What a row tells the help sheet: its title and the full text it has about itself. */
export type RowHelpRequest = { title: string; text?: string | null };

/**
 * Set by a page that can explain its rows (the settings pages): press and hold a row, or its
 * "What does this do?" accessibility action, calls it. Null elsewhere: rows behave as before.
 */
export const RowHelpContext = createContext<((row: RowHelpRequest) => void) | null>(null);
