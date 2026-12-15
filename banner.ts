/**
 * Banner Extension — switchable character banner for pi.
 *
 * Draws either the Purin (Pom Pom Purin) or My Melody header in truecolor
 * ANSI. The active banner is set on session_start and can be switched at
 * runtime with /banner:
 *
 *   /banner            cycle to the next banner (purin → melody → off)
 *   /banner purin      show the Purin banner
 *   /banner melody     show the My Melody banner
 *   /banner off        restore the built-in pi header
 *
 * Install: symlink into ~/.pi/agent/extensions/
 *   ln -s "$PWD/banner.ts" ~/.pi/agent/extensions/banner.ts
 *
 * Terminal-art rules that matter here:
 *  - Interior cells must be full blocks (█); half-blocks (▌▐▀▄) show the
 *    terminal background on their empty half.
 *  - Feature glyphs (eyes/mouth) need an explicit background color, or their
 *    cell keeps the black terminal background as a square around them.
 */

import type { ExtensionAPI, Theme } from "@earendil-works/pi-coding-agent";
import { VERSION } from "@earendil-works/pi-coding-agent";

// --- SHARED ---
const RESET = "\x1b[0m";
const DIM = "\x1b[2m";

const paint = (color: string, s: string) => `${color}${s}${RESET}`;

// Each row is a list of [color, text] segments so features can share a line.
type Seg = [string, string];
type Art = { label: string; tagline: string; rows: Seg[][] };

// --- PURIN COLORS ---
const PURIN_YELLOW = "\x1b[38;2;247;236;178m"; // body / face fill
const PURIN_BERET = "\x1b[38;2;122;42;42m"; // beret
const PURIN_DARK = "\x1b[38;2;92;60;36m"; // features
const PURIN_DARK_ON_YELLOW = `${PURIN_DARK}\x1b[48;2;247;236;178m`; // blended into face

function getPurinArt(): Seg[][] {
	return [
		// Beret
		[[PURIN_BERET, "           ▄▄▄▄▄▄▄▄           "]],
		[[PURIN_BERET, "        ▄▛▀▀▀▀▀▀▀▀▀▀▜▄        "]],
		// Head top (solid fill, rounded corners)
		[[PURIN_YELLOW, "       ▗██████████████▖       "]],
		// Eyes (solid face; floppy ears as separate blobs)
		[
			[PURIN_YELLOW, " ▗████ ████"],
			[PURIN_DARK_ON_YELLOW, "●"],
			[PURIN_YELLOW, "██████"],
			[PURIN_DARK_ON_YELLOW, "●"],
			[PURIN_YELLOW, "████ ████▖ "],
		],
		// Mouth
		[
			[PURIN_YELLOW, " █████ ███████"],
			[PURIN_DARK_ON_YELLOW, "ω"],
			[PURIN_YELLOW, "████████ █████ "],
		],
		// Ear tips + lower face
		[[PURIN_YELLOW, " ▐█▌   ████████████████   ▐█▌ "]],
		// Chin
		[[PURIN_YELLOW, "        ██████████████        "]],
		// Body
		[[PURIN_YELLOW, "       ▗██████████████▖       "]],
		[[PURIN_YELLOW, "       ████████████████       "]],
		// Legs
		[[PURIN_YELLOW, "        █████    █████        "]],
		// Feet
		[[PURIN_YELLOW, "         ███      ███         "]],
	];
}

// --- MY MELODY COLORS ---
const MELODY_PINK = "\x1b[38;2;244;176;192m"; // hood / ears
const MELODY_BLUE = "\x1b[38;2;168;212;238m"; // bow
const MELODY_WHITE = "\x1b[38;2;252;251;250m"; // face / body fill
const MELODY_BROWN = "\x1b[38;2;110;70;40m"; // eyes / mouth
const MELODY_BROWN_ON_WHITE = `${MELODY_BROWN}\x1b[48;2;252;251;250m`; // mouth blended into face
const MELODY_BLUSH = "\x1b[38;2;248;186;200m"; // cheeks

const MELODY_KNOT = "\x1b[38;2;140;190;222m"; // bow knot (darker blue)
const MELODY_SPARKLE = "\x1b[38;2;250;214;90m"; // sparkles / nose

// My Melody, drawn as a character grid so every row is column-aligned.
// One char per terminal cell; "." = transparent (terminal background).
//   B = bow blue        K = bow knot        P = hood/ear pink
//   W = face/body white E = eye brown       N = nose yellow
//   C = blush pink      M = mouth brown     Y = sparkle yellow
const MELODY_GRID = [
	"..........BBBBBBBBKKKKBBBBBBBB..........",
	"........BBBBBBBBBBKKKKBBBBBBBBBB........",
	"........BBBBBBBBBBKKKKBBBBBBBBBB........",
	"........BBBBBBBBBBBBBBBBBBBBBBBB........",
	"......PPPPPPPPPPPPPPPPPPPPPPPPPPPP......",
	"....PPPPPPPPPPPPPPPPPPPPPPPPPPPPPPPP....",
	"...PPPPPPPPWWWWWWWWWWWWWWWWWWPPPPPPPP...",
	"...PPPPPPPPWWWEEWWWWWWWWEEWWWPPPPPPPP...",
	"...PPPPPPPPWWWEEWWWWWWWWEEWWWPPPPPPPP...",
	"...PPPPPPPPWWWWWWWWNNWWWWWWWWPPPPPPPP...",
	"...PPPPPPPPWWCCWWWWWMWWWWCCWWPPPPPPPP...",
	"...PPPPPPPPWWWWWWWWWWWWWWWWWWPPPPPPPP...",
	"........PPPPPPWWWWWWWWWWWWPPPPPP....Y...",
	"............WWWWWWWWWWWWWWWW.........Y..",
	"............WWWWWWWWWWWWWWWW..........Y.",
	"..............WWWW....WWWW..............",
];

const MELODY_KEYS: Record<string, string> = {
	B: MELODY_BLUE,
	K: MELODY_KNOT,
	P: MELODY_PINK,
	W: MELODY_WHITE,
	E: MELODY_BROWN,
	N: MELODY_SPARKLE,
	C: MELODY_BLUSH,
	M: MELODY_BROWN_ON_WHITE,
	Y: MELODY_SPARKLE,
};

const MELODY_GLYPH: Record<string, string> = { Y: "✦", M: "ω" };

function getMelodyArt(): Seg[][] {
	return MELODY_GRID.map((line) => {
		const segs: Seg[] = [];
		let cur: string | undefined;
		let buf = "";
		const flush = () => {
			if (cur !== undefined && buf)
				segs.push([cur, buf.replace(/./g, (c) => (c === "." ? " " : (MELODY_GLYPH[c] ?? "█")))]);
		};
		for (const ch of line) {
			const color = ch === "." ? "" : MELODY_KEYS[ch];
			if (cur === undefined) {
				cur = color;
				buf = ch;
			} else if (color === cur) {
				buf += ch;
			} else {
				flush();
				cur = color;
				buf = ch;
			}
		}
		flush();
		return segs;
	});
}

const PURIN: Art = { label: "purin", tagline: "pom pom purin 🍮", rows: getPurinArt() };
const MELODY: Art = { label: "melody", tagline: "my melody 🎀", rows: getMelodyArt() };
function renderBanner(art: Art, theme: Theme): string[] {
	const lines = art.rows.map((row) => row.map(([color, text]) => paint(color, text)).join(""));
	const tagline = `${theme.fg("muted", `  ${art.tagline}`)}${theme.fg("dim", `  pi v${VERSION}`)}`;
	return ["", ...lines, tagline, ""];
}

/**
 * Same art as the TUI header, but as raw ANSI widget lines for RPC mode,
 * where ctx.ui.setHeader() is a no-op. RPC clients
 * render these lines above the editor, keeping the banner in one source of
 * truth instead of duplicating the art in every client.
 */
function renderBannerRpcLines(art: Art): string[] {
	const lines = art.rows.map((row) => row.map(([color, text]) => paint(color, text)).join(""));
	return ["", ...lines, `${DIM}  ${art.tagline}  pi v${VERSION}${RESET}`, ""];
}

type BannerState = { art: Art | null };

export default function (pi: ExtensionAPI) {
	const state: BannerState = { art: MELODY }; // default banner at session start

	function applyBanner(ctx: any) {
		if (ctx.mode === "tui") {
			if (state.art) {
				const art = state.art;
				ctx.ui.setHeader((_tui: unknown, theme: Theme) => ({
					render(_width: number): string[] {
						return renderBanner(art, theme);
					},
					invalidate() {},
				}));
			} else {
				ctx.ui.setHeader(undefined);
			}
		} else if (ctx.mode === "rpc") {
			// setHeader() is a no-op in RPC mode; deliver the banner as a widget
			// so RPC clients can render it (see renderBannerRpcLines).
			if (state.art) {
				ctx.ui.setWidget("banner", renderBannerRpcLines(state.art), { placement: "aboveEditor" });
			} else {
				ctx.ui.setWidget("banner", undefined as any);
			}
		}
	}

	pi.on("session_start", async (_event, ctx) => {
		applyBanner(ctx);
	});

	pi.registerCommand("banner", {
		description: "Switch the banner: /banner [purin|melody|off] (no args cycles)",
		handler: async (args: string, ctx: any) => {
			const arg = (args || "").trim().toLowerCase();
			if (!arg) {
				// Cycle: purin → melody → off → purin → …
				const order: (Art | null)[] = [PURIN, MELODY, null];
				const idx = state.art ? order.indexOf(state.art) : order.length - 1;
				state.art = order[(idx + 1) % order.length];
			} else if (arg === "purin" || arg === "pom" || arg === "pompompurin") {
				state.art = PURIN;
			} else if (arg === "melody" || arg === "mymelody" || arg === "my melody") {
				state.art = MELODY;
			} else if (arg === "off" || arg === "none" || arg === "builtin") {
				state.art = null;
			} else {
				ctx.ui.notify(`Unknown banner: ${arg} (try: purin, melody, off)`, "warning");
				return;
			}
			applyBanner(ctx);
			ctx.ui.notify(state.art ? `Banner: ${state.art.label}` : "Banner off (built-in header)", "info");
		},
	});
}