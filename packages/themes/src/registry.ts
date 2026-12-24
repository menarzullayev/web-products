import type { Theme } from './types.ts';
import bento from './themes/bento.ts';
import swiss from './themes/swiss.ts';
import sunny from './themes/sunny.ts';
import dark from './themes/dark.ts';
import neubrutalism from './themes/neubrutalism.ts';
import hardware from './themes/hardware.ts';
import editorial from './themes/editorial.ts';
import native from './themes/native.ts';
import soft from './themes/soft.ts';
import glass from './themes/glass.ts';

/** Same order as THEME_IDS. */
export const THEMES: Theme[] = [bento, swiss, sunny, dark, neubrutalism, hardware, editorial, native, soft, glass];
