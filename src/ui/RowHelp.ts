import { createContext } from 'react';

/**
 * What a row tells the help sheet: its title, the full text it has about itself and, for a
 * setting, its id in the settings registry.
 */
export type RowHelpRequest = { title: string; text?: string | null; id?: string };

/**
 * Set by a page that can explain its rows (the settings pages): press and hold a row, or its
 * "What does this do?" accessibility action, calls it. Null elsewhere: rows behave as before.
 */
export const RowHelpContext = createContext<((row: RowHelpRequest) => void) | null>(null);
