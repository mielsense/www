type Hints = { connection?: { saveData?: boolean }; deviceMemory?: number };
const { connection, deviceMemory = 8, hardwareConcurrency = 8 } = navigator as Navigator & Hints;

/** What the browser says about a small machine. It is only a first guess: him.ts watches how it goes. */
const small = deviceMemory <= 4 || hardwareConcurrency <= 2;

export const device = {
	/** the visitor asked for less data: only what is needed, when it is needed */
	saving: connection?.saveData ?? false,
	/** pixels across a picture, if it has to be made smaller */
	texture: small ? 768 : undefined,
	/** how finely he can bend */
	cells: small ? 96 : 160,
	/** pixels of the canvas for a pixel of the page */
	dpr: Math.min(small ? 1.5 : 2, devicePixelRatio)
};
