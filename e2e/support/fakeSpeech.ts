import type { Page } from '@playwright/test';

/**
 * Test double for the Web Speech API. The app only accepts spoken answers in the Memory and
 * Verbal Fluency tests, so we replace (webkit)SpeechRecognition with a fake whose "speech"
 * is scripted from the test. This also lets these tests run in Firefox/WebKit.
 */
export async function installFakeSpeech(page: Page) {
  await page.addInitScript(() => {
    class FakeSpeechRecognition {
      lang = 'en-US';
      continuous = false;
      interimResults = false;
      maxAlternatives = 1;
      onstart: ((e: unknown) => void) | null = null;
      onresult: ((e: unknown) => void) | null = null;
      onend: ((e: unknown) => void) | null = null;
      onerror: ((e: unknown) => void) | null = null;
      private results: Array<{ 0: { transcript: string; confidence: number }; isFinal: boolean; length: number }> = [];
      private running = false;

      start() {
        this.running = true;
        this.results = [];
        (window as any).__activeRecognition = this;
        setTimeout(() => this.onstart?.({}), 0);
      }
      stop() {
        if (!this.running) return;
        this.running = false;
        setTimeout(() => this.onend?.({}), 0);
      }
      abort() { this.stop(); }
      emit(transcript: string) {
        this.results.push({ 0: { transcript, confidence: 0.95 }, isFinal: true, length: 1 });
        this.onresult?.({ resultIndex: this.results.length - 1, results: this.results });
      }
    }
    (window as any).SpeechRecognition = FakeSpeechRecognition;
    (window as any).webkitSpeechRecognition = FakeSpeechRecognition;
  });
}

/** Simulates the user saying `text` into the currently active recognition session. */
export async function say(page: Page, text: string) {
  await page.waitForFunction(() => !!(window as any).__activeRecognition);
  await page.evaluate((t) => (window as any).__activeRecognition.emit(t), text);
}

/** Simulates a browser without the Web Speech API (e.g. Firefox). */
export async function removeSpeechSupport(page: Page) {
  await page.addInitScript(() => {
    delete (window as any).SpeechRecognition;
    delete (window as any).webkitSpeechRecognition;
    Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true });
    Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
  });
}
