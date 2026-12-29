import { ChangeDetectionStrategy, Component, EventEmitter, Output } from '@angular/core';

const EMOJIS = ('😀 😂 🤣 😊 😍 🥰 😘 😎 🤩 😉 😅 🙂 🤔 😏 😴 😢 😭 😡 😱 🥳 🤝 👍 👎 👌 🙏 👏 💪 ✌️ 👋 🤲 ❤️ 💙 💚 🔥 ✨ 🎉 ✅ ❌ ⏰ 📅 '
  + '📍 📞 💰 🏠 🔧 🔨 🪛 🧰 🪚 🧱 🎨 🚿 💡 🔌 🚪 🪟 🚗 ☕ 🇹🇳').split(' ');

/** Petits visages et symboles utiles entre clients et artisans. */
@Component({
  selector: 'app-emoji-panel',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (e of emojis; track e) { <button type="button" (click)="pick.emit(e)">{{ e }}</button> }`,
  styles: [`
    :host { display: grid; grid-template-columns: repeat(auto-fill, minmax(44px, 1fr)); height: 230px; overflow-y: auto; padding: 6px; overscroll-behavior: contain; }
    button { height: 44px; border: none; background: none; font-size: 27px; line-height: 1; padding: 0; cursor: pointer; border-radius: 8px; }
    button:active { background: var(--hover); }
  `]
})
export class EmojiPanelComponent {
  @Output() pick = new EventEmitter<string>();
  readonly emojis = EMOJIS;
}
