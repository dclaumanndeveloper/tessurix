/**
 * Fills process.env with the .env files of the project, as the commands do. The variables of the process win.
 * Returns the names of the files that were read.
 */
export function loadEnvironment(folder?: string, mode?: 'development' | 'production' | 'test'): string[]
/** The files of a mode, from the strongest to the weakest. */
export function environmentFiles(mode: 'development' | 'production' | 'test'): string[]
