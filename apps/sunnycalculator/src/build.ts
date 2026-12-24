/** One date for the whole build. The browser replaces it with the visitor's own date at once. */
export const builtOn = new Date().toISOString().slice(0, 10);
