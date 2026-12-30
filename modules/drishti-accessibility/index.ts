import { requireNativeModule } from 'expo';

export type ScreenNode = {
  /** Valid only until the next readScreen() call. */
  id: number;
  /** Short class name, e.g. "Button". */
  role: string;
  /** Visible text or content description; for unlabelled clickables, the text of their children. */
  label: string;
  /** [left, top, right, bottom] in screen pixels. */
  bounds: [number, number, number, number];
  clickable: boolean;
  editable: boolean;
  scrollable: boolean;
  password: boolean;
  focused: boolean;
  /** Only present on checkable nodes. */
  checked?: boolean;
};

export type Screen = { app: string; nodes: ScreenNode[] };

/** `scale` turns screenshot pixels into screen pixels. */
export type Screenshot = { base64: string; width: number; height: number; scale: number };

export type GlobalKey = 'back' | 'home' | 'recents' | 'notifications' | 'enter';

export type DrishtiAccessibilityModule = {
  isEnabled(): boolean;
  openAccessibilitySettings(): void;
  /** Starts the headless JS task "DrishtiCommand", exactly like the volume-key trigger. */
  trigger(): void;
  readScreen(): Promise<Screen>;
  /** JPEG, longest side at most 1280 px. */
  takeScreenshot(): Promise<Screenshot>;
  tap(id: number): Promise<void>;
  /** Screen pixels, not screenshot pixels. */
  tapAt(x: number, y: number): Promise<void>;
  typeText(id: number, text: string): Promise<void>;
  scroll(direction: 'up' | 'down' | 'left' | 'right'): Promise<void>;
  press(key: GlobalKey): Promise<void>;
  /** Matches the launcher label, ignoring case; rejects with the installed app names if none fits. */
  openApp(name: string): Promise<void>;
  openUrl(url: string): Promise<void>;
  vibrate(ms: number): void;
};

export default requireNativeModule<DrishtiAccessibilityModule>('DrishtiAccessibility');
