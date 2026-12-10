import { DIR_VECTORS } from '../core/simulation';
import type { GameAction, GameEvent, GameState } from '../core/types';
import { drawMap, renderAutomap } from '../render/automap';

const COLS = 13;
const ROWS = 9;

export class HudController {
  private readonly chronicle = document.querySelector<HTMLElement>('#event-chronicle')!;
  private readonly viewport = document.querySelector<HTMLCanvasElement>('#viewport3d')!;
  private readonly automap = document.querySelector<HTMLCanvasElement>('#automap')!;
  private readonly status = document.querySelector<HTMLElement>('#floor-status')!;
  private readonly inventory = document.querySelector<HTMLSelectElement>('#inventory')!;
  private readonly interactList = document.querySelector<HTMLElement>('#nearby')!;
  private readonly terminal = document.querySelector<HTMLElement>('#result')!;
  private lines: string[] = [];
  private inventoryKey = '';
  private nearbyKey = '';

  constructor(private readonly dispatch: (action: GameAction) => void) {}

  bind(state: () => GameState): void {
    this.viewport.addEventListener('click', (event) => {
      const box = this.viewport.getBoundingClientRect();
      const { left, top } = this.view(state());
      const tx = left + Math.floor((event.clientX - box.left) * COLS / box.width);
      const ty = top + Math.floor((event.clientY - box.top) * ROWS / box.height);
      this.dispatch({ type: 'INTERACT', tx, ty });
    });

    for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-key]')) {
      button.addEventListener('click', () => this.press(button.dataset.key!, state()));
    }
    window.addEventListener('keydown', (event) => {
      if (event.ctrlKey || event.altKey || event.metaKey || (event.target instanceof HTMLSelectElement && event.key !== 'Delete')) return;
      if (this.press(event.key.toLowerCase(), state())) event.preventDefault();
    });
  }

  private press(key: string, state: GameState): boolean {
    let action: GameAction;
    switch (key) {
      case 'arrowup': case 'w': action = { type: 'MOVE', dx: 0, dy: 1 }; break;
      case 'arrowdown': case 's': action = { type: 'MOVE', dx: 0, dy: -1 }; break;
      case 'a': action = { type: 'MOVE', dx: -1, dy: 0 }; break;
      case 'd': action = { type: 'MOVE', dx: 1, dy: 0 }; break;
      case 'arrowleft': case 'q': action = { type: 'TURN', delta: -1 }; break;
      case 'arrowright': case 'e': action = { type: 'TURN', delta: 1 }; break;
      case '1': case '2': case '3': case '4': action = { type: 'ATTACK', charIdx: Number(key) - 1 }; break;
      case 'z': action = { type: 'CAST_RUNE', glyph: 'Ignis' }; break;
      case 'x': action = { type: 'CAST_RUNE', glyph: 'Lux' }; break;
      case 'c': action = { type: 'CAST_RUNE', glyph: 'Ferrum' }; break;
      case 'h': action = { type: 'CAMP' }; break;
      case 'f': {
        const { dx, dy } = DIR_VECTORS[state.facing];
        action = { type: 'INTERACT', tx: state.partyPos.x + dx, ty: state.partyPos.y + dy };
        break;
      }
      case 'delete': {
        const id = Number(this.inventory.value);
        const charIdx = state.party.findIndex((char) => char.inventory.some((item) => item.invId === id));
        const invIdx = state.party[charIdx]?.inventory.findIndex((item) => item.invId === id) ?? -1;
        if (invIdx < 0) return true;
        action = { type: 'DROP_ITEM', charIdx, invIdx };
        break;
      }
      default: return false;
    }
    this.dispatch(action);
    return true;
  }

  private view(state: GameState) {
    return { left: state.partyPos.x - Math.floor(COLS / 2), top: state.partyPos.y - Math.floor(ROWS / 2), cols: COLS, rows: ROWS };
  }

  processEvents(events: GameEvent[]): void {
    const lines = events.flatMap((event) => {
      if (event.type === 'LOG') return [event.message];
      if (event.type === 'PARTY_HIT') return [`The party takes ${event.damage} damage.`];
      if (event.type === 'VICTORY') this.terminal.textContent = 'Descended to Floor 2';
      if (event.type === 'DEFEAT') this.terminal.textContent = 'The expedition fell. Reload to try again.';
      return [];
    });
    if (!lines.length) return;
    this.lines = [...this.lines, ...lines].slice(-6);
    this.chronicle.textContent = this.lines.join('\n');
  }

  render(state: GameState): void {
    drawMap(this.viewport, state, this.view(state), true);
    renderAutomap(this.automap, state);
    const { x, y } = state.partyPos;
    const chain = (engaged: boolean) => engaged ? 'engaged' : 'pending';
    this.status.textContent = `(${x}, ${y}) · ${['N', 'E', 'S', 'W'][state.facing]} · Chain A ${chain(state.chainA)} · Chain B ${chain(state.chainB)} · G3 ${state.props['23,3']?.open ? 'open' : 'shut'}`;
    for (const [i, char] of state.party.entries()) {
      const button = document.querySelector<HTMLButtonElement>(`[data-key="${i + 1}"]`)!;
      const armed = char.row === 0 || char.inventory.some((item) => item.name === 'Serrated Halberd');
      button.textContent = `${char.name} · ${char.hp} HP${char.cooldown > 0 ? ` · ${char.cooldown.toFixed(1)}s` : ''}`;
      button.disabled = !armed || char.hp <= 0 || char.cooldown > 0;
    }
    this.updateInventory(state);
    this.updateNearby(state);
  }

  private updateInventory(state: GameState): void {
    const entries = state.party.flatMap((char) => char.inventory.map((item) => ({
      value: String(item.invId), label: `${char.name} · ${item.name} (${item.kg} kg)`,
    })));
    const key = JSON.stringify(entries);
    if (key === this.inventoryKey) return;
    this.inventoryKey = key;
    const selected = this.inventory.value;
    this.inventory.replaceChildren(...entries.map(({ value, label }) => new Option(label, value)));
    if (entries.some(({ value }) => value === selected)) this.inventory.value = selected;
  }

  private updateNearby(state: GameState): void {
    const { x, y } = state.partyPos;
    const nearby = [{ dx: 0, dy: 0 }, ...DIR_VECTORS].flatMap(({ dx, dy }) => {
      const tx = x + dx;
      const ty = y + dy;
      const key = `${tx},${ty}`;
      const prop = state.props[key];
      const container = state.containers[key];
      const dropped = state.groundItems[key]?.length;
      const label = dropped ? 'Pick up dropped items' : container?.items.length ? `Loot ${container.label}`
        : prop?.type === 'gear_socket' && !prop.slotted ? 'Slot bronze gear'
        : prop?.type === 'lever' ? `Pull ${prop.id}`
        : prop && !prop.open && ['door', 'secret', 'gate_key'].includes(prop.type) ? `Open ${prop.id}` : '';
      return label ? [{ tx, ty, label }] : [];
    });
    const key = JSON.stringify(nearby);
    if (key === this.nearbyKey) return;
    this.nearbyKey = key;
    this.interactList.replaceChildren(...nearby.map(({ tx, ty, label }) => {
      const button = document.createElement('button');
      button.textContent = label;
      button.addEventListener('click', () => this.dispatch({ type: 'INTERACT', tx, ty }));
      return button;
    }));
  }
}
